import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ReplyView } from "@/components/admin/reply-view";
import { currentParticipant } from "@/lib/auth/session";
import { isResponder, turnOf } from "@/lib/conversations/inbox";
import { readReceiptFor } from "@/lib/conversations/read-receipt";
import { PROFILE_COLUMNS, profileOf } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

export const metadata: Metadata = { title: "Admin · Vex" };

export default async function AdminConversationPage({ params }: PageProps<"/admin/c/[id]">) {
  // The layout redirects others, but a layout and its page render in
  // parallel: the page checks the role too before reading anything.
  const participant = await currentParticipant();
  if (participant?.role !== "responder") notFound();

  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const [conversation, messages] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, owner_id, last_message_author_id, archived_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("messages")
      .select("id, body, author_id, created_at, edited_at")
      .eq("conversation_id", id)
      .order("created_at"),
  ]);
  if (conversation.error !== null || messages.error !== null) {
    console.error(
      "loading conversation failed",
      conversation.error?.message,
      messages.error?.message,
    );
    throw new Error(fr("Impossible de charger la conversation."));
  }
  if (conversation.data === null) notFound();

  const owner = conversation.data.owner_id;
  const [profile, ownerRead, hidden] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", owner).maybeSingle(),
    supabase
      .from("conversation_reads")
      .select("last_read_at")
      .eq("conversation_id", id)
      .eq("participant_id", owner)
      .maybeSingle(),
    supabase.from("hidden_conversations").select("conversation_id").eq("conversation_id", id).maybeSingle(),
  ]);
  // The name labels the user's messages and the composer: without it the
  // view still works, so the error is only logged.
  if (profile.error !== null) console.error("loading owner profile failed", profile.error.message);
  const ownerProfile = profile.data === null ? null : profileOf(profile.data);
  const ownerName = ownerProfile?.name ?? "";
  // "Lu" is a hint: without the read the thread is still right.
  if (ownerRead.error !== null) console.error("loading owner read failed", ownerRead.error.message);

  // Hiding only tidies the inbox: without the state, the header offers
  // « Masquer », which is harmless on a hidden conversation.
  if (hidden.error !== null) console.error("loading hidden state failed", hidden.error.message);
  const turn = turnOf({
    id: conversation.data.id,
    ownerId: owner,
    lastMessageAuthorId: conversation.data.last_message_author_id,
  });

  const thread = messages.data.map((m) => ({
    id: m.id,
    body: m.body,
    createdAt: m.created_at,
    editedAt: m.edited_at,
    // The responder's messages: on the right, and the scroll anchor.
    mine: isResponder(m.author_id, owner),
    authorName: ownerName,
    authorAvatarUrl: ownerProfile?.avatarUrl ?? null,
  }));

  return (
    <ReplyView
      conversationId={conversation.data.id}
      title={conversation.data.title}
      turn={turn}
      followUp={isResponder(conversation.data.last_message_author_id, owner)}
      ownerName={ownerName}
      // As in the inbox: a conversation to answer is never shown hidden.
      hidden={hidden.data !== null && turn === "answered"}
      archived={conversation.data.archived_at !== null}
      messages={thread}
      readReceiptId={readReceiptFor(thread, ownerRead.data?.last_read_at ?? null)}
    />
  );
}
