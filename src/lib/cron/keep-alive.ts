import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

// A Supabase project on the free plan pauses after a week without activity.
// One tiny read a day (a count, no rows) keeps it awake.

export type KeepAliveResult = { ok: true } | { ok: false; error: string };

export async function keepSupabaseAwake(): Promise<KeepAliveResult> {
  const { error } = await createAdminClient()
    .from("profiles")
    .select("id", { count: "exact", head: true });
  if (error !== null) return { ok: false, error: error.message };
  return { ok: true };
}
