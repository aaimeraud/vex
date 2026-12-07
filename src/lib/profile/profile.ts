import { supabaseUrl } from "@/lib/supabase/env";
import { fr } from "@/lib/typography";

// The rules of a profile, shared by the settings form (immediate feedback)
// and the Server Actions (the real check). The database repeats the name
// rule as a check constraint.

export const DISPLAY_NAME_MAX = 40;
export const PASSWORD_MIN = 12;
/** What the participant may pick; the browser then sends a 256 px square. */
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_SIZE = 256;
export const AVATAR_BUCKET = "avatars";

/** What the views show of a participant: the name, and the photo if any. */
export type ParticipantProfile = { name: string; avatarUrl: string | null };

/** A participant with no profile row yet: the views still render. */
export const UNKNOWN_PROFILE: ParticipantProfile = { name: "", avatarUrl: null };

/** The columns of `profiles` that `profileOf` reads, for a select. */
export const PROFILE_COLUMNS = "display_name, avatar_path, updated_at";

type ProfileRow = { display_name: string; avatar_path: string | null; updated_at: string };

export function profileOf(row: ProfileRow): ParticipantProfile {
  return { name: row.display_name, avatarUrl: avatarUrl(supabaseUrl(), row.avatar_path, row.updated_at) };
}

/** One file per participant, without extension (see uploadAvatar). */
export function avatarPath(participantId: string): string {
  return `${participantId}/avatar`;
}

export type Validation = { ok: true; value: string } | { ok: false; error: string };

/** Characters as PostgreSQL's char_length counts them (code points). */
function length(text: string): number {
  return [...text].length;
}

export function validateDisplayName(raw: string): Validation {
  const value = raw.trim();
  if (value === "") return { ok: false, error: fr("Écris un prénom.") };
  if (length(value) > DISPLAY_NAME_MAX) {
    return { ok: false, error: fr(`Le prénom fait ${DISPLAY_NAME_MAX} caractères au plus.`) };
  }
  return { ok: true, value };
}

const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
// Some browsers give a HEIC photo no type at all: its name tells.
const HEIC_NAME = /\.(heic|heif)$/i;

/** Null when the file can become a profile photo, else why not (French). */
export function checkAvatarFile(file: { name: string; type: string; size: number }): string | null {
  if (!AVATAR_TYPES.has(file.type) && !(file.type === "" && HEIC_NAME.test(file.name))) {
    return fr("Choisis une photo JPEG, PNG, WebP ou HEIC.");
  }
  if (file.size > AVATAR_MAX_BYTES) return fr("La photo dépasse 5 Mo. Choisis-en une plus légère.");
  return null;
}

/**
 * The public URL of a photo. `?v=` follows profiles.updated_at, so a new
 * photo at the same path is a new URL and no cache shows the old one.
 */
export function avatarUrl(base: string, path: string | null, updatedAt: string): string | null {
  if (path === null) return null;
  return `${base}/storage/v1/object/public/${AVATAR_BUCKET}/${path}?v=${Date.parse(updatedAt)}`;
}

const graphemes = new Intl.Segmenter("fr", { granularity: "grapheme" });

/** What stands in for a missing photo: the first letter of the name. */
export function initialOf(name: string): string {
  const first = graphemes.segment(name.trim())[Symbol.iterator]().next();
  return first.done === true ? "·" : first.value.segment.toLocaleUpperCase("fr");
}

/** Null when the new password is acceptable, else why not (French). */
export function validateNewPassword(current: string, next: string): string | null {
  if (length(next) < PASSWORD_MIN) {
    return fr(`Le nouveau mot de passe fait au moins ${PASSWORD_MIN} caractères.`);
  }
  if (next === current) return fr("Choisis un mot de passe différent de l'ancien.");
  return null;
}

/** The centred square of a photo, in its own pixels: what the avatar shows. */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side };
}
