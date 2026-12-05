"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { homePathFor } from "./role";
import { currentParticipant } from "./session";

/**
 * Where to go after signing in. The browser signs in itself, then asks the
 * server, which reads the role from the verified JWT. Being the first call
 * after a password sign-in, it also clears the lock code's wrong attempts.
 */
export async function landingPath(): Promise<"/" | "/admin" | "/login"> {
  const participant = await currentParticipant();
  if (participant === null) return "/login";

  // A password sign-in clears the lock code's wrong attempts. The database
  // only does it for a session whose JWT shows a password sign-in from the
  // last two minutes, so calling this from behind the lock changes nothing.
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_lock_attempts");
  if (error !== null) {
    // The sign-in still goes on; a locked-out code waits for the next one.
    console.error("reset_lock_attempts failed", error.code, error.message);
  }
  return homePathFor(participant.role);
}

export async function signOut(): Promise<never> {
  const supabase = await createClient();
  // scope "local": only this device. Other devices stay signed in.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error !== null) {
    // The cookies are cleared anyway; the error only means the server could
    // not revoke the refresh token. Log it and still leave.
    console.error("signOut failed", error.code ?? error.message);
  }
  redirect("/login");
}
