"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";

import { LiveRefresh } from "@/components/live-refresh";
import { msUntilIdleLock } from "@/lib/lock/lock";
import { isLockedNow, loadLock, notifyLockChange, saveActivity, saveLocked, subscribeToLock } from "@/lib/lock/storage";
import type { ParticipantProfile } from "@/lib/profile/profile";

import { LockScreen } from "./lock-screen";

// What counts as activity: a touch, a click, a scroll or a key, while the
// app is visible. Time in the background counts as idle.
// No "scroll": the app scrolls by itself too (a new message), and that is not
// the participant. A wheel, a swipe or a key is.
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
// Writing the time at every scroll event would be wasted work: once per
// few seconds is precise enough for a 5-minute lock.
const ACTIVITY_WRITE_MS = 5_000;
const LOCKED_TITLE = "Vex";
// The idle check never runs more often than this, even when due at once.
const MIN_IDLE_CHECK_MS = 1_000;

type LockContextValue = {
  /** Whether the participant has a lock code: the lock button shows then. */
  hasCode: boolean;
  lock: () => void;
};

const LockContext = createContext<LockContextValue>({ hasCode: false, lock: () => {} });

export function useLock(): LockContextValue {
  return use(LockContext);
}

/**
 * Hides the whole interface behind the lock screen when the app is locked:
 * by the lock button, after 5 minutes idle, or at launch if it was locked or
 * idle. The session and the live updates go on behind it.
 */
export function LockProvider({
  hasCode,
  me,
  home,
  children,
}: {
  /** null: the code could not be read; the device keeps the lock it had. */
  hasCode: boolean | null;
  me: ParticipantProfile;
  /** Where the live updates send back to when the open conversation is deleted. */
  home: string;
  children: ReactNode;
}) {
  const router = useRouter();
  // null on the server and while hydrating: the device has not been read
  // yet. With a code nothing shows until then, so a locked app never
  // flashes its content at launch.
  const lockedOnDevice = useSyncExternalStore<boolean | null>(subscribeToLock, isLockedNow, () => null);
  // Unknown code: the lock stored on the device holds, nothing more.
  const locked = hasCode === null ? lockedOnDevice === true : hasCode ? lockedOnDevice : false;
  const lastWrite = useRef(0);

  const lock = useCallback(() => saveLocked(true), []);

  const unlock = useCallback(() => {
    saveActivity(Date.now());
    saveLocked(false);
    // The list and thread were rendered before the lock: fresh ones now.
    router.refresh();
  }, [router]);

  // The code was removed: nothing stays locked on this device.
  useEffect(() => {
    if (hasCode === false) saveLocked(false);
  }, [hasCode]);

  // While unlocked: note activity, and lock once idle for 5 minutes.
  useEffect(() => {
    if (locked !== false || !hasCode) return;
    // Unlocked now: this moment counts as activity, so a long-closed app
    // opened just now does not lock again at the first check.
    saveActivity(Date.now());

    const noteActivity = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastWrite.current < ACTIVITY_WRITE_MS) return;
      lastWrite.current = now;
      saveActivity(now);
    };
    // Back from the background: the time away counted as idle.
    const onVisibility = () => {
      if (document.visibilityState === "visible") notifyLockChange();
    };

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const { lastActivityAt } = loadLock();
      const wait = lastActivityAt === null ? 0 : msUntilIdleLock(lastActivityAt, Date.now());
      timer = setTimeout(() => {
        // Re-reads the lock: idle long enough, the store now says locked.
        notifyLockChange();
        schedule();
      }, Math.max(wait, MIN_IDLE_CHECK_MS));
    };

    for (const event of ACTIVITY_EVENTS) window.addEventListener(event, noteActivity, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, noteActivity, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(timer);
    };
  }, [hasCode, locked]);

  // The tab's title would name the open conversation: plain "Vex" instead.
  // Next.js sets the title again at each refresh (the live updates go on),
  // so it is watched and put back while locked.
  useEffect(() => {
    if (locked === false) return;
    let pageTitle = document.title;
    const hide = () => {
      if (document.title === LOCKED_TITLE) return;
      pageTitle = document.title;
      document.title = LOCKED_TITLE;
    };
    hide();
    const observer = new MutationObserver(hide);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = pageTitle;
    };
  }, [locked]);

  const value = useMemo(() => ({ hasCode: hasCode === true, lock }), [hasCode, lock]);

  if (locked !== false) {
    return (
      <>
        {/* The live updates go on: the app is current when it opens. */}
        <LiveRefresh home={home} />
        {locked === true && <LockScreen me={me} onUnlock={unlock} />}
      </>
    );
  }
  return <LockContext value={value}>{children}</LockContext>;
}
