// The lock's rules, pure so they are tested without a browser: the code's
// shape, when the app locks by itself, and what the lock screen says.
// See content/docs/verrouillage.mdx.

import { fr } from "@/lib/typography";

/** The app locks itself after 5 minutes without activity. */
export const IDLE_LOCK_MS = 5 * 60_000;

/** A lock code is exactly 4 digits. */
export const CODE_LENGTH = 4;
const CODE_PATTERN = /^[0-9]{4}$/;

/** What the device remembers between launches (localStorage). */
export type StoredLock = { locked: boolean; lastActivityAt: number | null };

export const STORAGE_KEYS = { locked: "vex.lock.locked", lastActivityAt: "vex.lock.last-activity" } as const;

/** What the participant reads when a code is not 4 digits. */
export const CODE_SHAPE_ERROR = fr(`Le code fait exactement ${CODE_LENGTH} chiffres.`);

/** The French error for a new code typed twice, or null when it is fine. */
export function validateNewCode(code: string, confirmation: string): string | null {
  if (!CODE_PATTERN.test(code)) return CODE_SHAPE_ERROR;
  if (code !== confirmation) return fr("Les deux codes ne sont pas les mêmes.");
  return null;
}

/** Whether a code has the right shape before it is sent. */
export function isCodeShaped(code: string): boolean {
  return CODE_PATTERN.test(code);
}

/**
 * Whether the app opens locked: it was locked when it closed, or the last
 * activity is 5 minutes old or more. A time in the future means the clock
 * was moved: locking is the safe answer.
 */
export function shouldLockOnLaunch(stored: StoredLock, now: number): boolean {
  if (stored.locked) return true;
  if (stored.lastActivityAt === null) return false;
  return stored.lastActivityAt > now || now - stored.lastActivityAt >= IDLE_LOCK_MS;
}

/** Milliseconds left before the idle lock, from the last activity. */
export function msUntilIdleLock(lastActivityAt: number, now: number): number {
  return Math.max(0, IDLE_LOCK_MS - (now - lastActivityAt));
}

/**
 * Reads the stored values. Anything other than "1" or nothing for the lock
 * counts as locked: a tampered value must not open the app.
 */
export function readStoredLock(locked: string | null, lastActivityAt: string | null): StoredLock {
  const time = lastActivityAt === null ? NaN : Number(lastActivityAt);
  return {
    locked: locked !== null,
    lastActivityAt: Number.isFinite(time) ? time : null,
  };
}

/** The lock screen's line after a wrong code. */
export function attemptsMessage(attemptsLeft: number): string {
  if (attemptsLeft <= 1) return fr("Code incorrect. Encore 1 essai, puis l'appareil se déconnecte.");
  return fr(`Code incorrect. Encore ${attemptsLeft} essais.`);
}
