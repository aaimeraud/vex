import "server-only";

import { randomBytes } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Role } from "../auth/role.ts";
import type { Database } from "../supabase/database.types.ts";

// Account management with the service_role key. Shared by the admin script
// (scripts/admin.ts) and the test helpers, so both create accounts the same
// way. Relative `.ts` imports: Node runs the script without a bundler.

export type NewAccount = {
  email: string;
  password: string;
  displayName: string;
  role: Role;
};

const DISPLAY_NAME_MAX = 40;

export async function createAccount(
  admin: SupabaseClient<Database>,
  account: NewAccount,
): Promise<{ id: string }> {
  const displayName = account.displayName.trim();
  if (displayName.length < 1 || displayName.length > DISPLAY_NAME_MAX) {
    throw new Error(`The display name must be 1 to ${DISPLAY_NAME_MAX} characters long.`);
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: account.email,
    password: account.password,
    // No e-mail is ever sent: the account is usable right away.
    email_confirm: true,
    app_metadata: account.role === "responder" ? { role: "responder" } : {},
  });
  if (error !== null) {
    throw new Error(`Could not create ${account.email}: ${error.code ?? error.message}`);
  }

  const id = data.user.id;
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id, display_name: displayName });
  if (profileError !== null) {
    // An account without a profile would break the app: undo the creation.
    await deleteAccount(admin, id);
    throw new Error(`Could not create the profile of ${account.email}: ${profileError.message}`);
  }

  return { id };
}

export async function resetPassword(
  admin: SupabaseClient<Database>,
  email: string,
  password: string,
): Promise<void> {
  const id = await findAccountId(admin, email);
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error !== null) {
    throw new Error(`Could not reset the password of ${email}: ${error.code ?? error.message}`);
  }
}

export async function deleteAccount(admin: SupabaseClient<Database>, id: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error !== null) {
    throw new Error(`Could not delete account ${id}: ${error.code ?? error.message}`);
  }
}

/** 24 random characters, well above the 12-character minimum. */
export function generatePassword(): string {
  return randomBytes(18).toString("base64url");
}

async function findAccountId(admin: SupabaseClient<Database>, email: string): Promise<string> {
  // Vex has two accounts: the first page always holds them.
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error !== null) {
    throw new Error(`Could not list accounts: ${error.code ?? error.message}`);
  }
  const user = data.users.find((candidate) => candidate.email === email.toLowerCase());
  if (user === undefined) {
    throw new Error(`There is no account for ${email}.`);
  }
  return user.id;
}
