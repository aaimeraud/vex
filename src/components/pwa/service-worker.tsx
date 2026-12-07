"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js from every page, signed in or not: installing the app and,
 * later, its notifications need it. Renders nothing.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      // updateViaCache "none": the browser never takes sw.js (or what it
      // imports) from its HTTP cache when checking for an update.
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((error: unknown) => {
        // The app works without it; only notifications need it.
        console.error("service worker registration failed", error);
      });
  }, []);
  return null;
}
