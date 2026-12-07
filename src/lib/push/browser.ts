// The browser's push APIs, wrapped for the settings and the launch refresh.
// Client only: every function reads `navigator` or `window`.

import { deviceName, pushSupport, systemOf, type PushDevice, type PushSupport } from "./device";

/** Read in full so that Next.js inlines it in the client bundle. */
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function currentPushSupport(): PushSupport {
  return pushSupport({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    isAppleMobile: ["iPhone", "iPad"].includes(systemOf(navigator.userAgent, navigator.maxTouchPoints)),
    standalone: window.matchMedia("(display-mode: standalone)").matches,
  });
}

/** This browser's subscription, if it has one. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

/**
 * Asks for the permission, then subscribes. Call it straight from a click:
 * Safari only shows the permission prompt for a user gesture. Returns null
 * when the permission is refused.
 */
export async function subscribeThisDevice(): Promise<PushSubscription | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.subscribe({
    // Every push shows a notification: the only kind browsers allow.
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY),
  });
}

/** What the server stores of a subscription. */
export function deviceOf(subscription: PushSubscription): PushDevice | null {
  const { keys } = subscription.toJSON();
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;
  if (p256dh === undefined || auth === undefined) return null;
  return {
    endpoint: subscription.endpoint,
    p256dh,
    auth,
    deviceName: deviceName(navigator.userAgent, navigator.maxTouchPoints),
  };
}

/** The badge on the app's icon; silently nothing where the API is missing. */
export function setBadge(count: number): void {
  if (!("setAppBadge" in navigator)) return;
  const update = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
  // Refused outside the installed app on some browsers: only a comfort is lost.
  update.catch((error: unknown) => console.warn("the app badge could not be set", error));
}

/** The VAPID public key is base64url; subscribe() takes its bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
