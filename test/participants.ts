import { randomUUID } from "node:crypto";

import { createServerClient } from "@supabase/ssr";

import { createAccount, deleteAccount, generatePassword } from "@/lib/admin/accounts";
import type { Role } from "@/lib/auth/role";
import { createAdminClient } from "@/lib/supabase/admin";

import { cookieJar } from "./cookie-jar";

// Seam B helpers. Each test file creates its own participants with random
// e-mails, so tests never depend on the accounts of `pnpm admin create-local`.

export type TestParticipant = {
  id: string;
  email: string;
  password: string;
  role: Role;
};

/** Creates a confirmed account and its profile, like the admin script. */
export async function createTestParticipant(
  role: Role,
  displayName = role === "responder" ? "Léo" : "Camille",
): Promise<TestParticipant> {
  const email = `${role}-${randomUUID()}@vex.test`;
  const password = generatePassword();
  const { id } = await createAccount(createAdminClient(), { email, password, displayName, role });
  return { id, email, password, role };
}

/** Deletes the account; its profile goes with it (on delete cascade). */
export async function deleteTestParticipant(participant: TestParticipant): Promise<void> {
  await deleteAccount(createAdminClient(), participant.id);
}

/**
 * Signs in like the browser does and leaves the session cookies in the jar,
 * so the next Server Action call runs as this participant.
 */
export async function signInAs(participant: TestParticipant): Promise<void> {
  cookieJar.clear();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => cookieJar.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) {
          cookieJar.set(name, value, options);
        }
      },
    },
  });
  const { error } = await supabase.auth.signInWithPassword({
    email: participant.email,
    password: participant.password,
  });
  if (error !== null) {
    throw new Error(`Test sign-in failed: ${error.code ?? error.message}`);
  }
}

/** Runs the next Server Action call without any session. */
export function signOutOfJar(): void {
  cookieJar.clear();
}

/**
 * Server Actions end with `redirect()`, which throws a special error.
 * Resolves to the target path, or fails if the action did not redirect.
 */
export async function redirectOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    // Next.js redirect errors carry a `digest` string; any other value is
    // rethrown below, so reading it unchecked is safe.
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;")) {
      // Format: NEXT_REDIRECT;<type>;<url>;<status>;
      return digest.split(";")[2] ?? "";
    }
    throw error;
  }
  throw new Error("The action did not redirect.");
}
