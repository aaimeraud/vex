"use server";

import { currentParticipant } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

import { validateMessageBody } from "./message";
import { titleFromMessage } from "./title";

// Every write goes through these actions. Each one re-reads the session,
// validates its input by hand, writes with the caller's JWT so that RLS checks
// the rights, and returns a minimal result with errors in French.

export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const FORBIDDEN = fr("Tu ne peux pas faire cette action.");
const NOT_FOUND = fr("Cette conversation n'existe pas.");
const GENERIC = fr("Ton message n'a pas pu être envoyé. Réessaie dans un instant.");

// PostgreSQL error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const INSUFFICIENT_PRIVILEGE = "42501"; // includes RLS refusals
const CHECK_VIOLATION = "23514";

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
  return { ok: true, id: data };
}

/** Adds a message to a conversation the caller can see. */
export async function sendMessage(conversationId: string, body: string): Promise<ActionResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };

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
    return failure("sendMessage", error, NOT_FOUND);
  }
  return { ok: true, id: data.id };
}

function failure(
  action: string,
  error: { code: string; message: string },
  onForbidden: string,
): { ok: false; error: string } {
  switch (error.code) {
    case INSUFFICIENT_PRIVILEGE:
      return { ok: false, error: onForbidden };
    case CHECK_VIOLATION:
      // validateMessageBody() already applies the same rules: only reached
      // if they drift apart.
      return { ok: false, error: fr("Ce message n'est pas valide.") };
    default:
      console.error(`${action} failed`, error.code, error.message);
      return { ok: false, error: GENERIC };
  }
}
