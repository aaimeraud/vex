import { redirect } from "next/navigation";

import { AdminShell } from "@/components/admin/admin-shell";
import { LockProvider } from "@/components/lock/lock-provider";
import { currentParticipant } from "@/lib/auth/session";
import { turnOf } from "@/lib/conversations/inbox";
import { participantProfiles } from "@/lib/conversations/names";
import { previewOf } from "@/lib/conversations/preview";
import { lockCodeDefined } from "@/lib/lock/actions";
import { UNKNOWN_PROFILE } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";

// The real role check of /admin (the proxy only redirects for comfort).
// currentParticipant() verifies the JWT with getClaims(), never getSession().
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const participant = await currentParticipant();
  if (participant === null) {
    redirect("/login");
  }
  if (participant.role !== "responder") {
    // Silent: the user never learns that /admin exists.
    redirect("/");
  }

  // RLS lets the responder read every conversation. Only the last message of
  // each one is needed, for the preview.
  const supabase = await createClient();
  const [inbox, profiles, hidden, memories, hasLockCode] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, owner_id, last_message_at, last_message_author_id, unread, archived_at, messages(body)")
      .order("last_message_at", { ascending: false })
      .order("created_at", { referencedTable: "messages", ascending: false })
      .limit(1, { referencedTable: "messages" }),
    // For "Camille écrit…" in the list and the thread.
    participantProfiles(),
    supabase.from("hidden_conversations").select("conversation_id"),
    supabase.from("memories").select("user_id, content, updated_at"),
    lockCodeDefined(),
  ]);
  if (inbox.error !== null) {
    console.error("loading the inbox failed", inbox.error.message);
    throw new Error(fr("Impossible de charger les conversations."));
  }

  if (hidden.error !== null) {
    // Hiding only tidies: without it, every conversation shows.
    console.error("loading hidden conversations failed", hidden.error.message);
  }
  const hiddenIds = new Set((hidden.data ?? []).map((row) => row.conversation_id));

  if (memories.error !== null) {
    // The inbox still works; the panel says the note is missing and allows
    // no editing, since saving an empty copy would replace the real note.
    console.error("loading memories failed", memories.error.message);
  }

  const me = profiles[participant.id] ?? UNKNOWN_PROFILE;
  return (
    <LockProvider hasCode={hasLockCode} me={me} home="/admin">
      <AdminShell
        selfId={participant.id}
        me={me}
        profiles={profiles}
        memories={
          memories.error === null
            ? Object.fromEntries(
                memories.data.map((m) => [m.user_id, { content: m.content, updatedAt: m.updated_at }]),
              )
            : null
        }
        rows={inbox.data.map((c) => ({
          id: c.id,
          title: c.title,
          ownerId: c.owner_id,
          lastMessageAt: c.last_message_at,
          lastMessageAuthorId: c.last_message_author_id,
          unread: c.unread === true,
          preview: previewOf(c.messages[0]?.body ?? ""),
          archived: c.archived_at !== null,
          // Hidden only while answered: if the user wrote as it was being
          // hidden (the trigger ran first), it must still show « à répondre ».
          hidden:
            hiddenIds.has(c.id) &&
            turnOf({ id: c.id, ownerId: c.owner_id, lastMessageAuthorId: c.last_message_author_id }) ===
              "answered",
        }))}
      >
        {children}
      </AdminShell>
    </LockProvider>
  );
}
