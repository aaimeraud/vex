import { redirect } from "next/navigation";

import { UserShell } from "@/components/conversations/user-shell";
import { LockProvider } from "@/components/lock/lock-provider";
import { currentParticipant } from "@/lib/auth/session";
import { participantProfiles } from "@/lib/conversations/names";
import { lockCodeDefined } from "@/lib/lock/actions";
import { UNKNOWN_PROFILE } from "@/lib/profile/profile";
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
  const [conversations, profiles, hasLockCode] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, last_message_at, unread, archived_at")
      .order("last_message_at", { ascending: false }),
    // Her own name and photo for the footer, the responder's name for
    // "Léo écrit…".
    participantProfiles(),
    lockCodeDefined(),
  ]);
  if (conversations.error !== null) {
    // Shown by the nearest error boundary; the cause stays in the logs.
    console.error("loading conversations failed", conversations.error.message);
    throw new Error(fr("Impossible de charger les conversations."));
  }


  const me = profiles[participant.id] ?? UNKNOWN_PROFILE;
  return (
    <LockProvider hasCode={hasLockCode} me={me} home="/">
      <UserShell
        conversations={conversations.data.map((c) => ({
          id: c.id,
          title: c.title,
          lastMessageAt: c.last_message_at,
          // A computed field: null only for a row PostgREST could not compute.
          unread: c.unread === true,
          archived: c.archived_at !== null,
        }))}
        me={me}
        selfId={participant.id}
        profiles={profiles}
      >
        {children}
      </UserShell>
    </LockProvider>
  );
}
