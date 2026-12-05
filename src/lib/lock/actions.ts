"use server";

import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { currentParticipant } from "@/lib/auth/session";
import { withPasswordCheck } from "@/lib/auth/password-check";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";

import { attemptsMessage, CODE_SHAPE_ERROR, isCodeShaped, validateNewCode } from "./lock";

// The lock code's actions. Each checks the session itself (a Server Action
// is a public endpoint); the database functions check it again, and hold
// the rules: the hash, the counter, one attempt per second.

export type LockResult =
  | { ok: true }
  // signedOut: a fifth wrong password; this device is signed out.
  | { ok: false; error: string; signedOut?: true };

export type LockCheck =
  | { status: "ok" }
  | { status: "wrong" | "too_fast" | "error"; message: string }
  // The fifth wrong code: this device is signed out.
  | { status: "signed_out" };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const NOT_SAVED = fr("Le code n'a pas pu être enregistré. Réessaie dans un instant.");
const INVALID = fr("Ce que tu as saisi n'a pas pu être lu. Réessaie.");
const PASSWORD_REQUIRED = fr("Ton mot de passe est demandé pour changer le code.");

/**
 * Whether the signed-in participant has a code; null when it could not be
 * read. The device then keeps whatever lock it had: a failed read neither
 * lifts a lock nor invents one.
 */
export async function lockCodeDefined(): Promise<boolean | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("has_lock_code");
  if (error !== null) {
    console.error("has_lock_code failed", error.code, error.message);
    return null;
  }
  return data;
}

/**
 * Defines the code, or changes it. A first code needs no password; changing
 * one does (`password`), so someone in front of an unlocked app cannot set
 * their own.
 */
export async function setLockCode(code: string, confirmation: string, password: string | null): Promise<LockResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (typeof code !== "string" || typeof confirmation !== "string") return { ok: false, error: INVALID };
  if (password !== null && typeof password !== "string") return { ok: false, error: INVALID };

  const invalid = validateNewCode(code, confirmation);
  if (invalid !== null) return { ok: false, error: invalid };

  const supabase = await createClient();
  if (password === null) {
    const { data: exists, error: existsError } = await supabase.rpc("has_lock_code");
    if (existsError !== null) {
      console.error("setLockCode: has_lock_code failed", existsError.code, existsError.message);
      return { ok: false, error: NOT_SAVED };
    }
    if (exists) return { ok: false, error: PASSWORD_REQUIRED };
    const { error } = await supabase.rpc("set_lock_code", { code });
    if (error !== null) {
      console.error("set_lock_code failed", error.code, error.message);
      return { ok: false, error: NOT_SAVED };
    }
    return { ok: true };
  }

  const email = await emailOf(supabase);
  if (email === null) return { ok: false, error: SESSION_EXPIRED };
  // The fresh session proves the password to the database.
  return runChecked(supabase, email, password, async (checked) => (await checked.rpc("set_lock_code", { code })).error);
}

/** Removes the code, with the account password. */
export async function removeLockCode(password: string): Promise<LockResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (typeof password !== "string") return { ok: false, error: INVALID };

  const supabase = await createClient();
  const email = await emailOf(supabase);
  if (email === null) return { ok: false, error: SESSION_EXPIRED };
  return runChecked(supabase, email, password, async (checked) => (await checked.rpc("remove_lock_code")).error);
}

/** Checks the code typed on the lock screen. */
export async function verifyLockCode(code: string): Promise<LockCheck> {
  const participant = await currentParticipant();
  if (participant === null) return { status: "signed_out" };
  if (typeof code !== "string" || !isCodeShaped(code)) return { status: "error", message: CODE_SHAPE_ERROR };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_lock_code", { code }).single();
  if (error !== null) {
    console.error("verify_lock_code failed", error.code, error.message);
    return { status: "error", message: fr("Le code n'a pas pu être vérifié. Réessaie dans un instant.") };
  }

  const status = data.status;
  if (!isVerifyStatus(status)) {
    console.error("verify_lock_code: unknown status", status);
    return { status: "error", message: fr("Le code n'a pas pu être vérifié. Réessaie dans un instant.") };
  }
  switch (status) {
    case "ok":
    // The code was removed from another device (with the password): there
    // is nothing left to check against.
    case "no_code":
      return { status: "ok" };
    case "wrong":
      return { status: "wrong", message: attemptsMessage(data.attempts_left) };
    case "too_fast":
      return { status: "too_fast", message: fr("Attends une seconde avant de réessayer.") };
    case "locked_out":
      await signOutThisDevice(supabase);
      return { status: "signed_out" };
  }
}

// What verify_lock_code answers (see its migration). The generated type says
// `string`: SQL cannot type it closer, so the value is checked here.
const VERIFY_STATUSES = ["ok", "wrong", "locked_out", "too_fast", "no_code"] as const;
type VerifyStatus = (typeof VERIFY_STATUSES)[number];

function isVerifyStatus(value: string): value is VerifyStatus {
  return (VERIFY_STATUSES as readonly string[]).includes(value);
}

/**
 * Signs this device out: supabase-js `signOut({ scope: "local" })` ends this
 * session only. The participant's other devices keep theirs, and stay held
 * by the same counter.
 */
async function signOutThisDevice(supabase: Awaited<ReturnType<typeof createClient>>): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error !== null) {
    // The cookies are cleared anyway; only the refresh token's revoke failed.
    console.error("lock sign-out failed", error.code ?? error.message);
  }
}

async function emailOf(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error !== null || data.user.email === undefined) {
    console.error("lock: no user", error?.message);
    return null;
  }
  return data.user.email;
}

/**
 * Checks the password, runs the change with its fresh session, reports it.
 * A wrong password counts as a wrong code: from behind the lock, this form
 * must not become a way to guess the account password.
 */
async function runChecked(
  supabase: Awaited<ReturnType<typeof createClient>>,
  email: string,
  password: string,
  change: (checked: SupabaseClient<Database>) => Promise<PostgrestError | null>,
): Promise<LockResult> {
  const result = await withPasswordCheck(email, password, change);
  if (!result.ok) {
    if (!result.wrongPassword) return { ok: false, error: result.error };
    const { data: attemptsLeft, error } = await supabase.rpc("record_lock_password_failure");
    if (error !== null) {
      console.error("record_lock_password_failure failed", error.code, error.message);
      return { ok: false, error: result.error };
    }
    if (attemptsLeft <= 0) {
      await signOutThisDevice(supabase);
      return { ok: false, error: fr("Trop d'erreurs : l'appareil se déconnecte."), signedOut: true };
    }
    return { ok: false, error: result.error };
  }
  if (result.value !== null) {
    console.error("lock change failed", result.value.code, result.value.message);
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true };
}
