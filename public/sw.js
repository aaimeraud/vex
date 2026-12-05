// Vex's service worker, written by hand. It caches nothing: Vex needs the
// network for every message. It exists so the app can receive notifications
// (see content/docs/pwa.mdx). Served with no-cache headers (next.config.ts),
// so a new version is picked up on the next visit.

// A new version replaces the old one at once instead of waiting for every
// tab to close: there is no cache whose versions could mix.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
