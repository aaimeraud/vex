import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  createTestParticipant,
  deleteTestParticipant,
  signInAs,
  signOutOfJar,
  type TestParticipant,
} from "../../../test/participants";

import { changePassword, removeAvatar, updateDisplayName, uploadAvatar } from "./actions";
import { AVATAR_BUCKET, avatarPath } from "./profile";

const admin = createAdminClient();
let camille: TestParticipant;
let leo: TestParticipant;

beforeAll(async () => {
  camille = await createTestParticipant("user", "Camille");
  leo = await createTestParticipant("responder", "Léo");
});

afterAll(async () => {
  // A photo stays in Storage after its account is gone: removed here.
  await admin.storage.from(AVATAR_BUCKET).remove([avatarPath(camille.id), avatarPath(leo.id)]);
  await Promise.all([camille, leo].map(deleteTestParticipant));
});

async function storedProfile(id: string) {
  const { data, error } = await admin
    .from("profiles")
    .select("display_name, avatar_path, updated_at")
    .eq("id", id)
    .single();
  if (error !== null) throw new Error(`reading the profile failed: ${error.message}`);
  return data;
}

function photo(type: string, bytes = 64): FormData {
  const form = new FormData();
  form.set("photo", new File([new Uint8Array(bytes)], "avatar", { type }));
  return form;
}

describe("updateDisplayName", () => {
  it("renames the participant, without the spaces around the name", async () => {
    await signInAs(camille);
    expect(await updateDisplayName("  Cam ")).toEqual({ ok: true });
    expect((await storedProfile(camille.id)).display_name).toBe("Cam");
  });

  it("refuses an empty or too long name, before writing", async () => {
    await signInAs(camille);
    expect((await updateDisplayName("   ")).ok).toBe(false);
    expect((await updateDisplayName("a".repeat(41))).ok).toBe(false);
    expect((await storedProfile(camille.id)).display_name).toBe("Cam");
  });

  it("refuses a visitor without a session", async () => {
    signOutOfJar();
    expect((await updateDisplayName("Intrus")).ok).toBe(false);
  });
});

describe("uploadAvatar and removeAvatar", () => {
  it("stores the photo in the participant's folder and moves updated_at", async () => {
    await signInAs(camille);
    const before = (await storedProfile(camille.id)).updated_at;
    expect(await uploadAvatar(photo("image/webp"))).toEqual({ ok: true });

    const after = await storedProfile(camille.id);
    expect(after.avatar_path).toBe(avatarPath(camille.id));
    expect(Date.parse(after.updated_at)).toBeGreaterThan(Date.parse(before));
    const { data } = await admin.storage.from(AVATAR_BUCKET).list(camille.id);
    expect(data?.map((file) => file.name)).toEqual(["avatar"]);
  });

  it("replaces it at the same path", async () => {
    await signInAs(camille);
    expect(await uploadAvatar(photo("image/png", 128))).toEqual({ ok: true });
    const { data } = await admin.storage.from(AVATAR_BUCKET).list(camille.id);
    expect(data).toHaveLength(1);
  });

  it("refuses what the browser never sends: another type, a big file, no file", async () => {
    await signInAs(camille);
    expect((await uploadAvatar(photo("image/gif"))).ok).toBe(false);
    expect((await uploadAvatar(photo("image/webp", 2 * 1024 * 1024))).ok).toBe(false);
    expect((await uploadAvatar(new FormData())).ok).toBe(false);
  });

  it("removes the photo and the path", async () => {
    await signInAs(camille);
    expect(await removeAvatar()).toEqual({ ok: true });
    expect((await storedProfile(camille.id)).avatar_path).toBeNull();
    const { data } = await admin.storage.from(AVATAR_BUCKET).list(camille.id);
    expect(data).toEqual([]);
  });

  it("refuses a visitor without a session", async () => {
    signOutOfJar();
    expect((await uploadAvatar(photo("image/webp"))).ok).toBe(false);
    expect((await removeAvatar()).ok).toBe(false);
  });
});

describe("changePassword", () => {
  async function canSignIn(participant: TestParticipant, password: string): Promise<boolean> {
    const client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error } = await client.auth.signInWithPassword({ email: participant.email, password });
    return error === null;
  }

  it("refuses a wrong current password and changes nothing", async () => {
    await signInAs(leo);
    const result = await changePassword("pas-le-bon-mot-de-passe", "un-tout-nouveau-mot");
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/actuel/) });
    expect(await canSignIn(leo, leo.password)).toBe(true);
  });

  it("refuses a new password under 12 characters", async () => {
    await signInAs(leo);
    expect((await changePassword(leo.password, "court")).ok).toBe(false);
  });

  it("changes the password when the current one is right", async () => {
    await signInAs(leo);
    const next = `${leo.password}-nouveau`;
    expect(await changePassword(leo.password, next)).toEqual({ ok: true });
    expect(await canSignIn(leo, next)).toBe(true);
    expect(await canSignIn(leo, leo.password)).toBe(false);
    leo.password = next;
  });

  it("refuses a visitor without a session", async () => {
    signOutOfJar();
    expect((await changePassword("peu-importe-ici", "un-tout-nouveau-mot")).ok).toBe(false);
  });
});
