import { redirect } from "next/navigation";

import { UserShell } from "@/components/conversations/user-shell";
import { currentParticipant } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";

// The user view. Reads run under RLS with the user's session: she only ever
// receives her own conversations.
export default async function UserLayout({ children }: LayoutProps<"/">) {
  const participant = await currentParticipant();
  if (participant === null) redirect("/login");
  // The responder has his own view and never opens conversations.
  if (participant.role === "responder") redirect("/admin");

  const supabase = await createClient();
  const [conversations, profile] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, last_message_at, unread")
      .order("last_message_at", { ascending: false }),
    supabase.from("profiles").select("display_name").eq("id", participant.id).maybeSingle(),
  ]);
  if (conversations.error !== null) {
    // Shown by the nearest error boundary; the cause stays in the logs.
    console.error("loading conversations failed", conversations.error.message);
    throw new Error(fr("Impossible de charger les conversations."));
  }

  // The name only decorates the footer: the view still works without it.
  if (profile.error !== null) console.error("loading profile failed", profile.error.message);

  return (
    <UserShell
      conversations={conversations.data.map((c) => ({
        id: c.id,
        title: c.title,
        lastMessageAt: c.last_message_at,
        // A computed field: null only for a row PostgREST could not compute.
        unread: c.unread === true,
      }))}
      displayName={profile.data?.display_name ?? ""}
    >
      {children}
    </UserShell>
  );
}
