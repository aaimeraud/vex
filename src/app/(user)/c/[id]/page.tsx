import { notFound } from "next/navigation";

import { ConversationView } from "@/components/conversations/conversation-view";
import { currentParticipant } from "@/lib/auth/session";
import { readReceiptFor } from "@/lib/conversations/read-receipt";
import { PROFILE_COLUMNS, profileOf } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

export default async function ConversationPage({ params }: PageProps<"/c/[id]">) {
  const { id } = await params;
  // RLS hides other people's conversations: they get the same 404 as an id
  // that does not exist.
  if (!isUuid(id)) notFound();

  const participant = await currentParticipant();
  if (participant === null) notFound();

  const supabase = await createClient();
  const [conversation, messages, profiles, reads] = await Promise.all([
    supabase.from("conversations").select("id, title, archived_at").eq("id", id).maybeSingle(),
    supabase
      .from("messages")
      .select("id, body, author_id, created_at, edited_at")
      .eq("conversation_id", id)
      .order("created_at"),
    supabase.from("profiles").select(`id, ${PROFILE_COLUMNS}`),
    // The responder's read: the newest one if the role is ever shared.
    supabase
      .from("conversation_reads")
      .select("last_read_at")
      .eq("conversation_id", id)
      .neq("participant_id", participant.id)
      .order("last_read_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (conversation.error !== null || messages.error !== null) {
    console.error("loading conversation failed", conversation.error?.message, messages.error?.message);
    throw new Error(fr("Impossible de charger la conversation."));
  }
  if (conversation.data === null) notFound();

  // Names and photos only label the replies: the thread still reads
  // without them.
  if (profiles.error !== null) console.error("loading profiles failed", profiles.error.message);
  const authors = new Map((profiles.data ?? []).map((row) => [row.id, profileOf(row)]));
  // "Lu" is a hint: without the read the thread is still right.
  if (reads.error !== null) console.error("loading reads failed", reads.error.message);

  const thread = messages.data.map((m) => ({
    id: m.id,
    body: m.body,
    createdAt: m.created_at,
    editedAt: m.edited_at,
    mine: m.author_id === participant.id,
    authorName: authors.get(m.author_id)?.name ?? "",
    authorAvatarUrl: authors.get(m.author_id)?.avatarUrl ?? null,
  }));

  return (
    <ConversationView
      conversationId={conversation.data.id}
      title={conversation.data.title}
      archived={conversation.data.archived_at !== null}
      messages={thread}
      readReceiptId={readReceiptFor(thread, reads.data?.last_read_at ?? null)}
    />
  );
}
