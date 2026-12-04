import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import { saveMemory } from "./actions";

const admin = createAdminClient();
let camille: TestParticipant;
let leo: TestParticipant;

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
  leo = await createTestParticipant("responder", "Léo");
});

afterAll(async () => {
  // The note goes with Camille's profile (on delete cascade).
  await Promise.all([camille, leo].map(deleteTestParticipant));
});

async function storedMemory(userId: string) {
  const { data, error } = await admin
    .from("memories")
    .select("content, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error !== null) throw new Error(`reading the note failed: ${error.message}`);
  return data;
}

describe("saveMemory", () => {
  it("creates the note on the first save, then updates it", async () => {
    await signInAs(leo);
    const first = await saveMemory(camille.id, "Aime le vélo.");
    expect(first).toMatchObject({ ok: true });
    expect((await storedMemory(camille.id))?.content).toBe("Aime le vélo.");

    const second = await saveMemory(camille.id, "Aime le vélo et la montagne.");
    expect(second.ok).toBe(true);
    if (second.ok) expect(new Date(second.savedAt).getTime()).not.toBeNaN();
    expect((await storedMemory(camille.id))?.content).toBe("Aime le vélo et la montagne.");
  });

  it("refuses a note that is too long, before writing anything", async () => {
    await signInAs(leo);
    const result = await saveMemory(camille.id, "a".repeat(50_001));
    expect(result.ok).toBe(false);
    expect((await storedMemory(camille.id))?.content).toBe("Aime le vélo et la montagne.");
  });

  it("refuses the user, who never learns that a note exists", async () => {
    await signInAs(camille);
    const result = await saveMemory(camille.id, "Je lis ta note.");
    expect(result).toEqual({ ok: false, error: expect.any(String) });
    expect((await storedMemory(camille.id))?.content).toBe("Aime le vélo et la montagne.");
  });

  it("refuses a visitor without a session, and a bad id", async () => {
    signOutOfJar();
    expect((await saveMemory(camille.id, "x")).ok).toBe(false);
    await signInAs(leo);
    expect((await saveMemory("pas-un-uuid", "x")).ok).toBe(false);
  });

  it("refuses a note about the responder himself", async () => {
    await signInAs(leo);
    expect((await saveMemory(leo.id, "Moi.")).ok).toBe(false);
    expect(await storedMemory(leo.id)).toBeNull();
  });
});
