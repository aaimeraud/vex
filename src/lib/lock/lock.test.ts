import { describe, expect, it } from "vitest";

import { IDLE_LOCK_MS, attemptsMessage, msUntilIdleLock, readStoredLock, shouldLockOnLaunch, validateNewCode } from "./lock";

const NOW = 1_800_000_000_000;

describe("validateNewCode", () => {
  it("takes 4 digits typed twice the same", () => {
    expect(validateNewCode("0427", "0427")).toBeNull();
  });

  it("refuses anything but 4 digits", () => {
    expect(validateNewCode("427", "427")).toMatch(/4 chiffres/);
    expect(validateNewCode("04a7", "04a7")).toMatch(/4 chiffres/);
    expect(validateNewCode("04270", "04270")).toMatch(/4 chiffres/);
  });

  it("refuses two different codes", () => {
    expect(validateNewCode("0427", "0428")).toMatch(/pas les mêmes/);
  });
});

describe("shouldLockOnLaunch", () => {
  it("stays locked if it was", () => {
    expect(shouldLockOnLaunch({ locked: true, lastActivityAt: NOW }, NOW)).toBe(true);
  });

  it("locks when the last activity is 5 minutes old or more", () => {
    expect(shouldLockOnLaunch({ locked: false, lastActivityAt: NOW - IDLE_LOCK_MS }, NOW)).toBe(true);
    expect(shouldLockOnLaunch({ locked: false, lastActivityAt: NOW - IDLE_LOCK_MS + 1 }, NOW)).toBe(false);
  });

  it("opens on a first launch, with no activity stored", () => {
    expect(shouldLockOnLaunch({ locked: false, lastActivityAt: null }, NOW)).toBe(false);
  });

  it("locks when the stored time is in the future: the clock was moved", () => {
    expect(shouldLockOnLaunch({ locked: false, lastActivityAt: NOW + 60_000 }, NOW)).toBe(true);
  });
});

describe("msUntilIdleLock", () => {
  it("counts down from the last activity", () => {
    expect(msUntilIdleLock(NOW - 60_000, NOW)).toBe(IDLE_LOCK_MS - 60_000);
  });

  it("is never negative", () => {
    expect(msUntilIdleLock(NOW - 2 * IDLE_LOCK_MS, NOW)).toBe(0);
  });
});

describe("readStoredLock", () => {
  it("reads what was stored", () => {
    expect(readStoredLock("1", String(NOW))).toEqual({ locked: true, lastActivityAt: NOW });
    expect(readStoredLock(null, null)).toEqual({ locked: false, lastActivityAt: null });
  });

  it("treats unreadable values as missing, and an unreadable lock as locked", () => {
    expect(readStoredLock("1", "soon")).toEqual({ locked: true, lastActivityAt: null });
    expect(readStoredLock("yes", null)).toEqual({ locked: true, lastActivityAt: null });
  });
});

describe("attemptsMessage", () => {
  it("says how many attempts remain, in French", () => {
    expect(attemptsMessage(4)).toBe("Code incorrect. Encore 4 essais.");
    expect(attemptsMessage(1)).toBe("Code incorrect. Encore 1 essai, puis l’appareil se déconnecte.");
  });
});
