// Vex's service worker, written by hand. It caches nothing: Vex needs the
// network for every message. It exists so the app can receive notifications
// (see content/docs/pwa.mdx and content/docs/notifications.mdx). Served with no-cache headers (next.config.ts),
// so a new version is picked up on the next visit.

// A new version replaces the old one at once instead of waiting for every
// tab to close: there is no cache whose versions could mix.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

// Every push shows a notification: subscriptions are `userVisibleOnly`, and
// a browser may drop the subscription of a worker that stays silent. The
// JSON is the Declarative Web Push message of src/lib/push/payload.ts. Safari
// can show it without this worker; it still calls this handler when the
// worker is there, and the notification shown here replaces its own.
// What a notification falls back to when the message lacks it.
const DEFAULT_BODY = "Nouveau message";
const INBOX = "/admin";

self.addEventListener("push", (event) => {
  event.waitUntil(showPush(event.data));
});

async function showPush(data) {
  const notification = readMessage(data)?.notification ?? {};
  const title = typeof notification.title === "string" && notification.title !== "" ? notification.title : "Vex";
  await updateBadge(Number(notification.app_badge));
  await self.registration.showNotification(title, {
    body: typeof notification.body === "string" ? notification.body : DEFAULT_BODY,
    // The same conversation's tag: the newer notification replaces the older.
    tag: typeof notification.tag === "string" ? notification.tag : undefined,
    lang: "fr",
    dir: "ltr",
    icon: "/icons/icon-192.png",
    data: { navigate: typeof notification.navigate === "string" ? notification.navigate : INBOX },
  });
}

function readMessage(data) {
  try {
    return data?.json() ?? null;
  } catch {
    // Not JSON: the notification still shows, with the defaults.
    return null;
  }
}

async function updateBadge(count) {
  if (!Number.isInteger(count) || !("setAppBadge" in self.navigator)) return;
  try {
    await (count > 0 ? self.navigator.setAppBadge(count) : self.navigator.clearAppBadge());
  } catch (error) {
    // The badge is a comfort: a refusal changes nothing else.
    console.warn("the app badge could not be set", error);
  }
}

// A click opens the conversation: in the app's window if one is open,
// brought to the front, or in a new one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.navigate ?? INBOX, self.location.origin);
  // Only Vex's own pages.
  if (target.origin !== self.location.origin) return;
  event.waitUntil(openOrFocus(target.href));
});

async function openOrFocus(url) {
  // Only the windows this worker controls: navigate() refuses the others.
  // clients.claim() at activation makes every open Vex window one of them.
  const windows = await self.clients.matchAll({ type: "window" });
  const existing = windows[0];
  if (existing === undefined) {
    await self.clients.openWindow(url);
    return;
  }
  try {
    const focused = await existing.focus();
    await focused.navigate(url);
  } catch (error) {
    console.warn("reusing the open window failed", error);
    await self.clients.openWindow(url);
  }
}
