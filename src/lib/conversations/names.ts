import "server-only";

import { PROFILE_COLUMNS, profileOf, type ParticipantProfile } from "@/lib/profile/profile";
import { createClient } from "@/lib/supabase/server";

/**
 * Every participant's name and photo, by id. They only decorate ("Léo
 * écrit…", the footer, the messages): on failure the view goes on without.
 */
export async function participantProfiles(): Promise<Record<string, ParticipantProfile>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(`id, ${PROFILE_COLUMNS}`);
  if (error !== null) {
    console.error("loading profiles failed", error.message);
    return {};
  }
  return Object.fromEntries(data.map((row) => [row.id, profileOf(row)]));
}

/** Names alone, by id: what the typing line needs. */
export function namesOf(profiles: Readonly<Record<string, ParticipantProfile>>): Record<string, string> {
  return Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, profile.name]));
}
