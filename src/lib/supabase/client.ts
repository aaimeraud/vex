import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Browser client: sign-in, reads and Realtime, always under RLS.
// Sign-in happens here so the Auth rate limit by IP sees the real device.
export function createClient() {
  return createBrowserClient<Database>(supabaseUrl(), supabasePublishableKey());
}
