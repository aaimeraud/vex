import { redirect } from "next/navigation";

import { AdminShell } from "@/components/admin/admin-shell";
import { currentParticipant } from "@/lib/auth/session";
import { participantNames } from "@/lib/conversations/names";
import { previewOf } from "@/lib/conversations/preview";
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
  const [inbox, names] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, owner_id, last_message_at, last_message_author_id, unread, messages(body)")
      .order("last_message_at", { ascending: false })
      .order("created_at", { referencedTable: "messages", ascending: false })
      .limit(1, { referencedTable: "messages" }),
    // For "Camille écrit…" in the list and the thread.
    participantNames(),
  ]);
  if (inbox.error !== null) {
    console.error("loading the inbox failed", inbox.error.message);
    throw new Error(fr("Impossible de charger les conversations."));
  }

  return (
    <AdminShell
      selfId={participant.id}
      names={names}
      rows={inbox.data.map((c) => ({
        id: c.id,
        title: c.title,
        ownerId: c.owner_id,
        lastMessageAt: c.last_message_at,
        lastMessageAuthorId: c.last_message_author_id,
        unread: c.unread === true,
        preview: previewOf(c.messages[0]?.body ?? ""),
      }))}
    >
      {children}
    </AdminShell>
  );
}
