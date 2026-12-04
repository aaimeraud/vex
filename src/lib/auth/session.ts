import "server-only";

import { isAuthSessionMissingError } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";

import { roleFromClaims, type Role } from "./role";

export type Participant = { id: string; role: Role };

// Verifies the JWT (getClaims), unlike getSession() which trusts the cookie.
// Returns null when nobody is signed in.
export async function currentParticipant(): Promise<Participant | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null) {
    // No session is the normal signed-out case. Anything else (Auth down,
    // bad signature) is logged, then treated as signed out: fail closed.
    if (!isAuthSessionMissingError(error)) {
      console.error("getClaims failed", error.code ?? error.message);
    }
    return null;
  }
  if (data === null) {
    return null;
  }
  return { id: data.claims.sub, role: roleFromClaims(data.claims) };
}
