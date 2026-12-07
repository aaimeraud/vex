"use server";

import type { Role } from "@/lib/auth/role";
import { currentParticipant } from "@/lib/auth/session";
import { notifyNewConversation, notifyNewMessage } from "@/lib/push/sender";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

import { turnOf } from "./inbox";
import { validateMessageBody } from "./message";
import { titleFromMessage, validateTitle } from "./title";

// Every write goes through these actions. Each one re-reads the session,
// validates its input by hand, writes with the caller's JWT so that RLS checks
// the rights, and returns a minimal result with errors in French.

export type ActionResult = { ok: true; id: string } | { ok: false; error: string };
export type DoneResult = { ok: true } | { ok: false; error: string };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const FORBIDDEN = fr("Tu ne peux pas faire cette action.");
const NOT_FOUND = fr("Cette conversation n'existe pas.");
const GENERIC = fr("Ton message n'a pas pu être envoyé. Réessaie dans un instant.");
const NOT_ANSWERED = fr("Cette conversation attend ta réponse : elle ne peut pas être masquée.");
const NOT_DONE = fr("Ça n'a pas marché. Réessaie dans un instant.");
const NOT_EDITABLE = fr("Tu ne peux modifier que tes propres messages.");
const NO_VERSIONS = fr("Les versions précédentes n'ont pas pu être chargées.");
const NOT_EDITED = fr("Ta modification n'a pas pu être enregistrée. Réessaie dans un instant.");

// PostgreSQL error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const INSUFFICIENT_PRIVILEGE = "42501"; // includes RLS refusals
const CHECK_VIOLATION = "23514";
// Vex's own: more than 30 writes in a minute (limit_message_writes trigger).
const TOO_MANY_WRITES = "VX429";

/** Opens a conversation with its first message. The user only. */
export async function createConversation(body: string): Promise<ActionResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  // RLS refuses it too; checking here gives a clear message.
  if (participant.role !== "user") return { ok: false, error: FORBIDDEN };

  const validation = validateMessageBody(body);
  if (!validation.ok) return validation;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_conversation", {
    title: titleFromMessage(validation.body),
    body: validation.body,
  });
  if (error !== null) {
    return failure("createConversation", error, FORBIDDEN);
  }
  // After the save, and never failing: the message is there either way.
  await notifyNewConversation(data);
  return { ok: true, id: data };
}

/** The user writes again in one of her conversations. */
export async function sendMessage(conversationId: string, body: string): Promise<ActionResult> {
  return addMessage("sendMessage", "user", conversationId, body);
}

/** The responder replies, or follows up on his own unanswered message. */
export async function replyToConversation(
  conversationId: string,
  body: string,
): Promise<ActionResult> {
  return addMessage("replyToConversation", "responder", conversationId, body);
}

/**
 * Records that the caller has read the conversation up to now. Called when
 * it opens, then regularly while it stays visible.
 */
export async function markConversationRead(conversationId: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_conversation_read", {
    conversation_id: conversationId,
  });
  if (error !== null) return failure("markConversationRead", error, NOT_FOUND);
  return { ok: true };
}

/**
 * Hides an answered conversation from the responder's inbox. The responder
 * only; hiding twice is fine. The user's next message unhides it (trigger).
 */
export async function hideConversation(conversationId: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (participant.role !== "responder") return { ok: false, error: FORBIDDEN };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  const supabase = await createClient();
  const conversation = await supabase
    .from("conversations")
    .select("id, owner_id, last_message_author_id")
    .eq("id", conversationId)
    .maybeSingle();
  if (conversation.error !== null) return failure("hideConversation", conversation.error, NOT_FOUND, NOT_DONE);
  if (conversation.data === null) return { ok: false, error: NOT_FOUND };
  // RLS refuses it too; checking here gives a clear message.
  const turn = turnOf({
    id: conversation.data.id,
    ownerId: conversation.data.owner_id,
    lastMessageAuthorId: conversation.data.last_message_author_id,
  });
  if (turn === "to-answer") return { ok: false, error: NOT_ANSWERED };

  const { error } = await supabase
    .from("hidden_conversations")
    .upsert({ conversation_id: conversationId }, { ignoreDuplicates: true });
  // A refusal here: the user wrote in between, the conversation awaits a reply.
  if (error !== null) return failure("hideConversation", error, NOT_ANSWERED, NOT_DONE);
  return { ok: true };
}

/** Shows a hidden conversation again. The responder only. */
export async function showConversation(conversationId: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (participant.role !== "responder") return { ok: false, error: FORBIDDEN };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  const supabase = await createClient();
  const { error } = await supabase
    .from("hidden_conversations")
    .delete()
    .eq("conversation_id", conversationId);
  if (error !== null) return failure("showConversation", error, FORBIDDEN, NOT_DONE);
  return { ok: true };
}

/**
 * Edits one of the caller's own messages, with the same rules as sending.
 * The trigger keeps the previous body as a version and sets edited_at; the
 * conversation's order and turn stay as they were.
 */
export async function editMessage(messageId: string, body: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (!isUuid(messageId)) return { ok: false, error: NOT_EDITABLE };

  const validation = validateMessageBody(body);
  if (!validation.ok) return validation;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .update({ body: validation.body })
    .eq("id", messageId)
    .select("id")
    .maybeSingle();
  if (error !== null) return failure("editMessage", error, NOT_EDITABLE, NOT_EDITED);
  // RLS filters out a message that is not the caller's: no row, no error.
  if (data === null) return { ok: false, error: NOT_EDITABLE };
  return { ok: true };
}

export type MessageVersion = { id: string; body: string; replacedAt: string };
export type VersionsResult = { ok: true; versions: MessageVersion[] } | { ok: false; error: string };

/** The earlier bodies of a message, newest first. Loaded when asked for. */
export async function messageVersions(messageId: string): Promise<VersionsResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (!isUuid(messageId)) return { ok: false, error: NO_VERSIONS };

  const supabase = await createClient();
  // RLS: the versions of a message the caller cannot see come back empty.
  const { data, error } = await supabase
    .from("message_versions")
    .select("id, body, replaced_at")
    .eq("message_id", messageId)
    .order("replaced_at", { ascending: false });
  if (error !== null) return failure("messageVersions", error, NO_VERSIONS, NO_VERSIONS);
  return {
    ok: true,
    versions: data.map((v) => ({ id: v.id, body: v.body, replacedAt: v.replaced_at })),
  };
}

/** Renames a conversation. Both participants; 1 to 100 characters. */
export async function renameConversation(conversationId: string, title: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  const validation = validateTitle(title);
  if (!validation.ok) return validation;

  return updateConversation("renameConversation", conversationId, { title: validation.title });
}

/** Moves one of her conversations to her archives. The user only. */
export async function archiveConversation(conversationId: string): Promise<DoneResult> {
  return changeArchive("archiveConversation", conversationId, new Date().toISOString());
}

/** Brings an archived conversation back to her main list. The user only. */
export async function unarchiveConversation(conversationId: string): Promise<DoneResult> {
  return changeArchive("unarchiveConversation", conversationId, null);
}

/**
 * Deletes one of her conversations for good, with its messages, versions,
 * reads and hiding (on delete cascade). The user only; there is no trash.
 */
export async function deleteConversation(conversationId: string): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  // RLS refuses it too; checking here gives a clear message.
  if (participant.role !== "user") return { ok: false, error: FORBIDDEN };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .delete()
    .eq("id", conversationId)
    .select("id")
    .maybeSingle();
  if (error !== null) return failure("deleteConversation", error, NOT_FOUND, NOT_DONE);
  // RLS filters out a conversation that is not hers: nothing deleted.
  if (data === null) return { ok: false, error: NOT_FOUND };
  return { ok: true };
}

async function changeArchive(
  logLabel: string,
  conversationId: string,
  archivedAt: string | null,
): Promise<DoneResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  // RLS and a trigger refuse it too; checking here gives a clear message.
  if (participant.role !== "user") return { ok: false, error: FORBIDDEN };
  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };

  return updateConversation(logLabel, conversationId, { archived_at: archivedAt });
}

async function updateConversation(
  logLabel: string,
  conversationId: string,
  changes: { title: string } | { archived_at: string | null },
): Promise<DoneResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .update(changes)
    .eq("id", conversationId)
    .select("id")
    .maybeSingle();
  // validateTitle() applies the table's rules: only reached if they drift.
  if (error?.code === CHECK_VIOLATION) return { ok: false, error: fr("Ce titre n'est pas valide.") };
  if (error !== null) return failure(logLabel, error, FORBIDDEN, NOT_DONE);
  // RLS filters out a conversation the caller cannot change: no row.
  if (data === null) return { ok: false, error: NOT_FOUND };
  return { ok: true };
}

// RLS lets both roles write in the conversations they see: each action
// checks its own role here, on the server.
async function addMessage(
  logLabel: string,
  role: Role,
  conversationId: string,
  body: string,
): Promise<ActionResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (participant.role !== role) return { ok: false, error: FORBIDDEN };

  if (!isUuid(conversationId)) return { ok: false, error: NOT_FOUND };
  const validation = validateMessageBody(body);
  if (!validation.ok) return validation;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, body: validation.body })
    .select("id")
    .single();
  if (error !== null) {
    // RLS hides other people's conversations: a refusal means "not found",
    // so nobody learns that the conversation exists.
    return failure(logLabel, error, NOT_FOUND);
  }
  // Only the user's messages notify the responder; this never fails.
  if (role === "user") await notifyNewMessage(data.id);
  return { ok: true, id: data.id };
}

function failure(
  action: string,
  error: { code: string; message: string },
  onForbidden: string,
  onOther: string = GENERIC,
): { ok: false; error: string } {
  switch (error.code) {
    case INSUFFICIENT_PRIVILEGE:
      return { ok: false, error: onForbidden };
    case CHECK_VIOLATION:
      // validateMessageBody() already applies the same rules: only reached
      // if they drift apart.
      return { ok: false, error: fr("Ce message n'est pas valide.") };
    case TOO_MANY_WRITES:
      return { ok: false, error: fr("Trop de messages, réessaie dans un instant.") };
    default:
      console.error(`${action} failed`, error.code, error.message);
      return { ok: false, error: onOther };
  }
}
