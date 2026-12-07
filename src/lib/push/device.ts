// The browser side of a push subscription: which device it is, whether it
// can subscribe at all, and what the server accepts from it. Pure, so the
// rules are tested without a browser.

import { fr } from "@/lib/typography";

export const DEVICE_NAME_MAX_LENGTH = 80;
// The browser's keys are base64url strings of fixed size (65 and 16 bytes):
// these bounds only refuse nonsense, the table has the same.
const P256DH_MAX_LENGTH = 200;
const AUTH_MAX_LENGTH = 100;

const INVALID_ENDPOINT = fr("Cet appareil n'a pas donné d'adresse valide.");
export const INVALID_KEYS = fr("Cet appareil n'a pas donné de clés valides.");
const UNKNOWN_SYSTEM = fr("Appareil");
const UNKNOWN_BROWSER = fr("Navigateur");

export type PushDevice = {
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceName: string;
};

/**
 * « iPhone · Safari », from the user agent. iPadOS presents itself as a Mac:
 * a touch screen gives it away.
 */
export function deviceName(userAgent: string, maxTouchPoints: number): string {
  return `${systemOf(userAgent, maxTouchPoints)} · ${browserOf(userAgent)}`;
}

/** « iPhone », « Mac »…: the system part of the device name. */
export function systemOf(ua: string, maxTouchPoints: number): string {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return maxTouchPoints > 1 ? "iPad" : "Mac";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return UNKNOWN_SYSTEM;
}

// Order matters: Edge and Chrome on iOS also say « Safari », Edge also says
// « Chrome ».
function browserOf(ua: string): string {
  if (/Edg(e|A|iOS)?\//.test(ua)) return "Edge";
  if (/Firefox\/|FxiOS\//.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return UNKNOWN_BROWSER;
}

export type PushSupport = "ready" | "install-first" | "unsupported";

export type BrowserFeatures = {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  /** iPhone or iPad: push only works in the app added to the home screen. */
  isAppleMobile: boolean;
  /** Opened from the home screen, not in a browser tab. */
  standalone: boolean;
};

export function pushSupport(features: BrowserFeatures): PushSupport {
  // In Safari on iOS, the push APIs are missing until the app is installed:
  // check this before concluding it is unsupported.
  if (features.isAppleMobile && !features.standalone) return "install-first";
  if (!features.hasServiceWorker || !features.hasPushManager || !features.hasNotification) return "unsupported";
  return "ready";
}

export type DeviceValidation = { ok: true; device: PushDevice } | { ok: false; error: string };

/**
 * What the server accepts from the browser, checked again on the server.
 * The input comes from the network: every field is checked, types included.
 */
export function validateDevice(input: Record<keyof PushDevice, unknown>): DeviceValidation {
  const { endpoint, p256dh, auth, deviceName: name } = input;
  if (typeof endpoint !== "string") return { ok: false, error: INVALID_ENDPOINT };
  if (typeof p256dh !== "string" || typeof auth !== "string") return { ok: false, error: INVALID_KEYS };
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return { ok: false, error: INVALID_ENDPOINT };
  }
  if (url.protocol !== "https:") return { ok: false, error: INVALID_ENDPOINT };
  if (p256dh === "" || auth === "" || p256dh.length > P256DH_MAX_LENGTH || auth.length > AUTH_MAX_LENGTH) {
    return { ok: false, error: INVALID_KEYS };
  }
  // A name only tells the devices apart: a strange one is cut or replaced,
  // never refused.
  const deviceName = (typeof name === "string" ? name.trim().slice(0, DEVICE_NAME_MAX_LENGTH) : "") || UNKNOWN_SYSTEM;
  return { ok: true, device: { endpoint, p256dh, auth, deviceName } };
}
