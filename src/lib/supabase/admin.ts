import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database.types.ts";
import { serviceRoleKey, supabaseUrl } from "./env.ts";

// service_role client: bypasses RLS. Only for the admin script, the push
// sender and the cron. The key is only ever read from the environment.
export function createAdminClient() {
  return createClient<Database>(supabaseUrl(), serviceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
