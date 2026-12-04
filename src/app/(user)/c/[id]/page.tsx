import { notFound } from "next/navigation";

import { ConversationView } from "@/components/conversations/conversation-view";
import { currentParticipant } from "@/lib/auth/session";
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
  const [conversation, messages, profiles] = await Promise.all([
    supabase.from("conversations").select("id, title").eq("id", id).maybeSingle(),
    supabase
      .from("messages")
      .select("id, body, author_id, created_at")
      .eq("conversation_id", id)
      .order("created_at"),
    supabase.from("profiles").select("id, display_name"),
  ]);
  if (conversation.error !== null || messages.error !== null) {
    console.error("loading conversation failed", conversation.error?.message, messages.error?.message);
    throw new Error(fr("Impossible de charger la conversation."));
  }
  if (conversation.data === null) notFound();

  // Names only label the replies: the thread still reads without them.
  if (profiles.error !== null) console.error("loading names failed", profiles.error.message);
  const names = new Map((profiles.data ?? []).map((p) => [p.id, p.display_name]));

  return (
    <ConversationView
      conversationId={conversation.data.id}
      title={conversation.data.title}
      messages={messages.data.map((m) => ({
        id: m.id,
        body: m.body,
        createdAt: m.created_at,
        mine: m.author_id === participant.id,
        authorName: names.get(m.author_id) ?? "",
      }))}
    />
  );
}
