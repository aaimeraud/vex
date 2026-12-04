"use server";

import { createClient as createStatelessClient } from "@supabase/supabase-js";

import { translateAuthError } from "@/lib/auth/errors";
import { currentParticipant } from "@/lib/auth/session";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";

import { AVATAR_BUCKET, avatarPath, validateDisplayName, validateNewPassword } from "./profile";

// The settings panel's actions. Each one checks the session itself: a
// Server Action is a public endpoint. RLS (profiles, Storage) limits every
// write to the caller's own row and folder all the same.

export type ProfileResult = { ok: true } | { ok: false; error: string };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const NOT_SAVED = fr("Le changement n'a pas pu être enregistré. Réessaie dans un instant.");
const INVALID = fr("Ce que tu as saisi n'a pas pu être lu. Réessaie.");

export async function updateDisplayName(name: string): Promise<ProfileResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  // The types are TypeScript's promise, not the caller's.
  if (typeof name !== "string") return { ok: false, error: INVALID };

  const validation = validateDisplayName(name);
  if (!validation.ok) return validation;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: validation.value })
    .eq("id", participant.id);
  if (error !== null) {
    console.error("updateDisplayName failed", error.code, error.message);
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true };
}

// The browser sends a 256 px square: WebP, or PNG where it cannot encode
// WebP (see resize-avatar.ts). The same rules as the bucket's (migration
// create_avatars_bucket), checked first to answer in French.
const UPLOAD_TYPES = new Set(["image/webp", "image/png"]);
const UPLOAD_MAX_BYTES = 1024 * 1024;

// avatarPath: one file per participant, without extension, so replacing a
// WebP with a PNG leaves nothing behind. Storage serves it with the type it
// was sent with.
export async function uploadAvatar(form: FormData): Promise<ProfileResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };

  const photo = form.get("photo");
  if (!(photo instanceof File) || !UPLOAD_TYPES.has(photo.type) || photo.size > UPLOAD_MAX_BYTES) {
    return { ok: false, error: fr("Cette photo n'a pas pu être préparée. Essaie avec une autre.") };
  }

  const supabase = await createClient();
  const path = avatarPath(participant.id);
  const upload = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, photo, { upsert: true, contentType: photo.type });
  if (upload.error !== null) {
    console.error("uploadAvatar: storage failed", upload.error.message);
    return { ok: false, error: NOT_SAVED };
  }
  // Written even when the path is the same: the trigger moves updated_at,
  // which changes the photo's URL (see avatarUrl).
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", participant.id);
  if (error !== null) {
    console.error("uploadAvatar: profile failed", error.code, error.message);
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true };
}

export async function removeAvatar(): Promise<ProfileResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };

  const supabase = await createClient();
  // The profile first: if Storage then fails, the initial shows and the
  // orphan file harms no one.
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", participant.id);
  if (error !== null) {
    console.error("removeAvatar: profile failed", error.code, error.message);
    return { ok: false, error: NOT_SAVED };
  }
  const removal = await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(participant.id)]);
  if (removal.error !== null) {
    console.error("removeAvatar: storage failed, file left behind", removal.error.message);
  }
  return { ok: true };
}

/**
 * Checks the current password, then sets the new one. Supabase's
 * updateUser() does not ask for the current password: it is checked by
 * signing in with it on a client that keeps no session and touches no
 * cookie, whose session is then revoked.
 */
export async function changePassword(current: string, next: string): Promise<ProfileResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (typeof current !== "string" || typeof next !== "string") return { ok: false, error: INVALID };

  const invalid = validateNewPassword(current, next);
  if (invalid !== null) return { ok: false, error: invalid };

  const supabase = await createClient();
  const { data: user, error: userError } = await supabase.auth.getUser();
  const email = user.user?.email;
  if (userError !== null || email === undefined) {
    console.error("changePassword: no user", userError?.message);
    return { ok: false, error: SESSION_EXPIRED };
  }

  const checker = createStatelessClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const check = await checker.auth.signInWithPassword({ email, password: current });
  if (check.error !== null) {
    if (check.error.code === "invalid_credentials") {
      return { ok: false, error: fr("Le mot de passe actuel n'est pas le bon.") };
    }
    // A rate limit or a timeout says nothing about the password.
    console.error("changePassword: check failed", check.error.code ?? check.error.message);
    return { ok: false, error: translateAuthError(check.error.code) };
  }
  // Only this check's session: the participant's own sessions stay open.
  const revoke = await checker.auth.signOut({ scope: "local" });
  if (revoke.error !== null) console.error("changePassword: check session not revoked", revoke.error.message);

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error !== null) {
    console.error("changePassword failed", error.code ?? error.message);
    // weak_password, same_password… each has its French sentence.
    return { ok: false, error: translateAuthError(error.code) };
  }
  return { ok: true };
}
