// The lock's memory on this device. localStorage, not a cookie: the lock is
// the device's, and the server never needs it. Every access is guarded:
// private browsing or a full disk can make localStorage throw.

import { readStoredLock, shouldLockOnLaunch, STORAGE_KEYS, type StoredLock } from "./lock";

export function loadLock(): StoredLock {
  try {
    return readStoredLock(
      localStorage.getItem(STORAGE_KEYS.locked),
      localStorage.getItem(STORAGE_KEYS.lastActivityAt),
    );
  } catch (error) {
    console.error("lock: localStorage unreadable", error);
    return { locked: false, lastActivityAt: null };
  }
}

export function saveLocked(locked: boolean): void {
  try {
    if (locked) localStorage.setItem(STORAGE_KEYS.locked, "1");
    else localStorage.removeItem(STORAGE_KEYS.locked);
  } catch (error) {
    console.error("lock: localStorage not writable", error);
  }
  notifyLockChange();
}

export function saveActivity(at: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastActivityAt, String(at));
  } catch (error) {
    console.error("lock: localStorage not writable", error);
  }
}

/** After a password sign-in: the device starts unlocked and active. */
export function clearLock(now: number): void {
  saveLocked(false);
  saveActivity(now);
}

// ---------------------------------------------------------------------------
// A store for useSyncExternalStore: whether the app is locked right now.
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();

/** Tells the subscribed components to read the lock again. */
export function notifyLockChange(): void {
  for (const listener of listeners) listener();
}

export function subscribeToLock(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab locked or unlocked the app.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.locked || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Locked by the button, or idle for 5 minutes since the last activity. */
export function isLockedNow(): boolean {
  return shouldLockOnLaunch(loadLock(), Date.now());
}
