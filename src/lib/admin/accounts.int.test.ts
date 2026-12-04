import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";

import { createAdminClient } from "@/lib/supabase/admin";

import { createAccount, deleteAccount, generatePassword, resetPassword } from "./accounts";

const admin = createAdminClient();
const created: string[] = [];

afterAll(async () => {
  await Promise.all(created.map((id) => deleteAccount(admin, id)));
});

function anonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false } },
  );
}

async function newAccount(role: "responder" | "user", displayName: string) {
  const email = `${role}-${crypto.randomUUID()}@vex.test`;
  const password = generatePassword();
  const { id } = await createAccount(admin, { email, password, displayName, role });
  created.push(id);
  return { id, email, password };
}

describe("createAccount", () => {
  it("creates a confirmed responder who can sign in, with role and profile", async () => {
    const { id, email, password } = await newAccount("responder", "Léo");

    const { data, error } = await anonClient().auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    expect(data.user?.app_metadata.role).toBe("responder");

    const { data: profile } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", id)
      .single();
    expect(profile?.display_name).toBe("Léo");
  });

  it("gives the user no role", async () => {
    const { email, password } = await newAccount("user", "Camille");
    const { data } = await anonClient().auth.signInWithPassword({ email, password });
    expect(data.user?.app_metadata.role).toBeUndefined();
  });

  it("refuses an invalid display name and leaves no account behind", async () => {
    const email = `user-${crypto.randomUUID()}@vex.test`;
    await expect(
      createAccount(admin, { email, password: generatePassword(), displayName: " ", role: "user" }),
    ).rejects.toThrow(/display name/i);

    const { data } = await admin.auth.admin.listUsers();
    expect(data.users.some((user) => user.email === email)).toBe(false);
  });
});

describe("resetPassword", () => {
  it("replaces the password: the old one stops working", async () => {
    const { email, password } = await newAccount("user", "Camille");
    const newPassword = generatePassword();

    await resetPassword(admin, email, newPassword);

    const old = await anonClient().auth.signInWithPassword({ email, password });
    expect(old.error?.code).toBe("invalid_credentials");
    const fresh = await anonClient().auth.signInWithPassword({ email, password: newPassword });
    expect(fresh.error).toBeNull();
  });

  it("fails clearly for an unknown e-mail", async () => {
    await expect(
      resetPassword(admin, "personne@vex.test", generatePassword()),
    ).rejects.toThrow(/no account/i);
  });
});

describe("generatePassword", () => {
  it("meets the 12-character minimum and differs every time", () => {
    const a = generatePassword();
    expect(a.length).toBeGreaterThanOrEqual(12);
    expect(generatePassword()).not.toBe(a);
  });
});
