import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { landingPath } from "@/lib/auth/actions";
import { createAdminClient } from "@/lib/supabase/admin";

import { cookieJar } from "../../../test/cookie-jar";
import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import { lockCodeDefined, removeLockCode, setLockCode, verifyLockCode } from "./actions";

const admin = createAdminClient();
let camille: TestParticipant;

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
});

afterAll(async () => {
  await deleteTestParticipant(camille);
});

async function storedLock() {
  const { data, error } = await admin
    .from("lock_codes")
    .select("failed_attempts, code_hash")
    .eq("participant_id", camille.id)
    .maybeSingle();
  if (error !== null) throw new Error(`reading the lock failed: ${error.message}`);
  return data;
}

// The database allows one attempt per second: the last one moves back in
// time instead of the test waiting.
async function aSecondLater() {
  const { error } = await admin
    .from("lock_codes")
    .update({ last_attempt_at: new Date(Date.now() - 2000).toISOString() })
    .eq("participant_id", camille.id);
  if (error !== null) throw new Error(`moving the last attempt failed: ${error.message}`);
}

function sessionCookies(): number {
  return cookieJar.getAll().filter(({ name }) => name.includes("auth-token")).length;
}

describe("setLockCode", () => {
  it("defines a first code without the password", async () => {
    await signInAs(camille);
    expect(await lockCodeDefined()).toBe(false);
    expect(await setLockCode("0427", "0427", null)).toEqual({ ok: true });
    expect(await lockCodeDefined()).toBe(true);
    expect((await storedLock())?.code_hash).toMatch(/^\$2a\$/);
  });

  it("refuses a malformed or mistyped code, before writing", async () => {
    expect((await setLockCode("427", "427", null)).ok).toBe(false);
    expect((await setLockCode("0427", "0428", null)).ok).toBe(false);
  });

  it("asks for the password to change it", async () => {
    expect(await setLockCode("1111", "1111", null)).toEqual({
      ok: false,
      error: expect.stringMatching(/mot de passe/),
    });
    expect((await setLockCode("1111", "1111", "pas-le-bon-mot-de-passe")).ok).toBe(false);
    // From behind the lock, guessing the password costs attempts.
    expect((await storedLock())?.failed_attempts).toBe(1);
    expect(await setLockCode("1111", "1111", camille.password)).toEqual({ ok: true });
  });

  it("refuses a visitor without a session", async () => {
    signOutOfJar();
    expect((await setLockCode("1111", "1111", null)).ok).toBe(false);
    expect(await verifyLockCode("1111")).toEqual({ status: "signed_out" });
    // Unknown, not false: the device keeps the lock it had.
    expect(await lockCodeDefined()).toBeNull();
  });
});

describe("verifyLockCode", () => {
  it("opens with the right code", async () => {
    await signInAs(camille);
    await aSecondLater();
    expect(await verifyLockCode("1111")).toEqual({ status: "ok" });
  });

  it("says how many attempts remain after a wrong code", async () => {
    await aSecondLater();
    expect(await verifyLockCode("0000")).toEqual({ status: "wrong", message: "Code incorrect. Encore 4 essais." });
  });

  it("refuses a second attempt within a second, without counting it", async () => {
    expect((await verifyLockCode("0000")).status).toBe("too_fast");
    expect((await storedLock())?.failed_attempts).toBe(1);
  });

  it("signs this device out at the fifth wrong code", async () => {
    for (let attempt = 2; attempt <= 4; attempt++) {
      await aSecondLater();
      expect((await verifyLockCode("0000")).status).toBe("wrong");
    }
    await aSecondLater();
    expect(sessionCookies()).toBeGreaterThan(0);
    expect(await verifyLockCode("0000")).toEqual({ status: "signed_out" });
    expect(sessionCookies()).toBe(0);
  });

  it("locks every other device out too", async () => {
    // Another device: a session that has not gone through the landing page.
    await signInAs(camille);
    await aSecondLater();
    expect(await verifyLockCode("1111")).toEqual({ status: "signed_out" });
  });
});

describe("password sign-in", () => {
  it("resets the counter when the app lands after signing in", async () => {
    await signInAs(camille);
    await landingPath();
    expect((await storedLock())?.failed_attempts).toBe(0);
    await aSecondLater();
    expect(await verifyLockCode("1111")).toEqual({ status: "ok" });
  });
});

describe("a wrong password while locked", () => {
  it("signs the device out at the fifth error, like a wrong code", async () => {
    await signInAs(camille);
    await landingPath();
    const { error } = await admin.from("lock_codes").update({ failed_attempts: 4 }).eq("participant_id", camille.id);
    if (error !== null) throw new Error(`setting the counter failed: ${error.message}`);
    expect(await removeLockCode("pas-le-bon-mot-de-passe")).toEqual({
      ok: false,
      error: expect.stringMatching(/déconnecte/),
      signedOut: true,
    });
    expect(sessionCookies()).toBe(0);
  });
});

describe("removeLockCode", () => {
  it("needs the password", async () => {
    // Back after the sign-out above: the login page clears the counter.
    await signInAs(camille);
    await landingPath();
    expect((await removeLockCode("pas-le-bon-mot-de-passe")).ok).toBe(false);
    expect(await lockCodeDefined()).toBe(true);
    expect(await removeLockCode(camille.password)).toEqual({ ok: true });
    expect(await lockCodeDefined()).toBe(false);
  });

  it("lets a device still showing the lock screen open", async () => {
    await aSecondLater();
    expect(await verifyLockCode("1111")).toEqual({ status: "ok" });
  });
});
