"use client";

import { useSyncExternalStore } from "react";

// Dates are shown in the device's time zone, which the server does not know.
// This hook returns null during the server render and hydration, then the
// device's current time, refreshed every minute so "Aujourd’hui" and the
// greeting follow midnight and the moments of the day.

const REFRESH_MS = 60_000;
let now: Date | null = null;

function subscribe(onChange: () => void) {
  const timer = setInterval(() => {
    now = new Date();
    onChange();
  }, REFRESH_MS);
  return () => clearInterval(timer);
}

function getSnapshot(): Date {
  now ??= new Date();
  return now;
}

export function useDeviceNow(): Date | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
