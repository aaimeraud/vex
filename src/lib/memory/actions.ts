"use server";

import { currentParticipant } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

import { validateMemory } from "./memory";

export type SaveMemoryResult = { ok: true; savedAt: string } | { ok: false; error: string };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const FORBIDDEN = fr("Tu ne peux pas faire cette action.");
const NOT_SAVED = fr("La mémoire n'a pas pu être enregistrée. Réessaie dans un instant.");

/**
 * Saves the responder's note about a user: created on the first save, then
 * replaced (upsert). The responder only; RLS refuses anyone else too.
 */
export async function saveMemory(userId: string, content: string): Promise<SaveMemoryResult> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (participant.role !== "responder") return { ok: false, error: FORBIDDEN };
  // A note is about a user: never a malformed id, never the responder himself.
  if (!isUuid(userId) || userId === participant.id) return { ok: false, error: FORBIDDEN };

  const validation = validateMemory(content);
  if (!validation.ok) return validation;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memories")
    .upsert({ user_id: userId, content: validation.content }, { onConflict: "user_id" })
    .select("updated_at")
    .single();
  if (error !== null) {
    console.error("saveMemory failed", error.code, error.message);
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true, savedAt: data.updated_at };
}
