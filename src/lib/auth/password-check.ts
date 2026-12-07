import "server-only";

import { createClient as createStatelessClient, type SupabaseClient } from "@supabase/supabase-js";

import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { fr } from "@/lib/typography";

import { translateAuthError } from "./errors";

/** `wrongPassword` lets each form name its own field in the message. */
export type PasswordChecked<T> = { ok: true; value: T } | { ok: false; wrongPassword: boolean; error: string };

/**
 * Checks the account password, then runs `run` with the session that check
 * opened. That session is fresh: its JWT proves a password sign-in just
 * happened, which the database asks for before changing a lock code. The
 * session is revoked afterwards (scope "local": only this one); the
 * participant's own sessions stay open.
 */
export async function withPasswordCheck<T>(
  email: string,
  password: string,
  run: (checked: SupabaseClient<Database>) => Promise<T>,
): Promise<PasswordChecked<T>> {
  // No cookies: signing in here must not replace the caller's session.
  const checker = createStatelessClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const check = await checker.auth.signInWithPassword({ email, password });
  if (check.error !== null) {
    if (check.error.code === "invalid_credentials") {
      return { ok: false, wrongPassword: true, error: fr("Le mot de passe n'est pas le bon.") };
    }
    // A rate limit or a timeout says nothing about the password.
    console.error("password check failed", check.error.code ?? check.error.message);
    return { ok: false, wrongPassword: false, error: translateAuthError(check.error.code) };
  }
  try {
    return { ok: true, value: await run(checker) };
  } finally {
    const revoke = await checker.auth.signOut({ scope: "local" });
    if (revoke.error !== null) console.error("password check session not revoked", revoke.error.message);
  }
}
