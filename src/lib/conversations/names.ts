import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Display names by participant id, from the profiles. Names only decorate
 * ("Léo écrit…", the footer): on failure the view goes on without them.
 */
export async function participantNames(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, display_name");
  if (error !== null) {
    console.error("loading names failed", error.message);
    return {};
  }
  return Object.fromEntries(data.map((profile) => [profile.id, profile.display_name]));
}
