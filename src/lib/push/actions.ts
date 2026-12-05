"use server";

import { currentParticipant } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fr } from "@/lib/typography";
import { isUuid } from "@/lib/uuid";

import { validateDevice, type PushDevice } from "./device";
import { sendTestNotification } from "./sender";

// The responder's devices, from his settings. Each action re-reads the
// session, checks the role, validates its input, and writes with his JWT:
// RLS keeps every row his own.

export type DoneResult = { ok: true } | { ok: false; error: string };

export type SavedDevice = { id: string; endpoint: string; deviceName: string };

const SESSION_EXPIRED = fr("Ta session a expiré. Reconnecte-toi.");
const FORBIDDEN = fr("Tu ne peux pas faire cette action.");
const NOT_SAVED = fr("Cet appareil n'a pas pu être enregistré. Réessaie dans un instant.");
const NOT_REMOVED = fr("Cet appareil n'a pas pu être retiré. Réessaie dans un instant.");
const NOT_LOADED = fr("Tes appareils n'ont pas pu être chargés.");
const NO_DEVICE = fr("Aucun appareil n'a reçu la notification.");

async function responder(): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const participant = await currentParticipant();
  if (participant === null) return { ok: false, error: SESSION_EXPIRED };
  if (participant.role !== "responder") return { ok: false, error: FORBIDDEN };
  return { ok: true, id: participant.id };
}

/**
 * Saves this browser's subscription, or refreshes it: an upsert on the
 * endpoint, so the same device never shows twice. A trigger moves
 * last_seen_at. Called after subscribing and at each launch of the app.
 */
export async function savePushDevice(input: Record<keyof PushDevice, unknown>): Promise<DoneResult> {
  const caller = await responder();
  if (!caller.ok) return caller;

  const validation = validateDevice(input);
  if (!validation.ok) return validation;
  const { endpoint, p256dh, auth, deviceName } = validation.device;

  const supabase = await createClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint, p256dh, auth, device_name: deviceName }, { onConflict: "endpoint" });
  if (error !== null) {
    console.error("savePushDevice failed", error.code, error.message);
    return { ok: false, error: NOT_SAVED };
  }
  return { ok: true };
}

/** His subscribed devices, the most recently seen first. */
export async function listPushDevices(): Promise<{ ok: true; devices: SavedDevice[] } | { ok: false; error: string }> {
  const caller = await responder();
  if (!caller.ok) return caller;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, device_name")
    .order("last_seen_at", { ascending: false });
  if (error !== null) {
    console.error("listPushDevices failed", error.code, error.message);
    return { ok: false, error: NOT_LOADED };
  }
  return {
    ok: true,
    devices: data.map((row) => ({
      id: row.id,
      endpoint: row.endpoint,
      deviceName: row.device_name,
    })),
  };
}

/** Stops notifications on one of his devices. */
export async function removePushDevice(id: string): Promise<DoneResult> {
  const caller = await responder();
  if (!caller.ok) return caller;
  if (!isUuid(id)) return { ok: false, error: NOT_REMOVED };

  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("id", id);
  if (error !== null) {
    console.error("removePushDevice failed", error.code, error.message);
    return { ok: false, error: NOT_REMOVED };
  }
  return { ok: true };
}

/** Sends the test notification to all his devices. */
export async function sendTestPush(): Promise<{ ok: true; sent: number } | { ok: false; error: string }> {
  const caller = await responder();
  if (!caller.ok) return caller;

  const sent = await sendTestNotification(caller.id);
  if (sent === 0) return { ok: false, error: NO_DEVICE };
  return { ok: true, sent };
}
