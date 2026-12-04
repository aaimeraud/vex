"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { homePathFor } from "./role";
import { currentParticipant } from "./session";

/**
 * Where to go after signing in. The browser signs in itself, then asks the
 * server, which reads the role from the verified JWT.
 */
export async function landingPath(): Promise<"/" | "/admin" | "/login"> {
  const participant = await currentParticipant();
  return participant === null ? "/login" : homePathFor(participant.role);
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
