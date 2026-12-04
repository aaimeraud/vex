// Admin script: creates the accounts and resets passwords. The service_role
// key is read from the environment only: in local, `pnpm admin` loads it
// from .env.local, which git ignores; it is never written in the code.
// Run with `pnpm admin <command>`; see content/docs/demarrage-local.mdx.
import { parseArgs } from "node:util";

import {
  createAccount,
  generatePassword,
  resetPassword,
} from "../src/lib/admin/accounts.ts";
import type { Role } from "../src/lib/auth/role.ts";
import { createAdminClient } from "../src/lib/supabase/admin.ts";

const USAGE = `Usage:
  pnpm admin create-local
      Local only: creates the two fictitious accounts, with random
      passwords printed once.
  pnpm admin create --role <responder|user> --email <e-mail> --name <display name>
      Creates an account with a random password, printed once.
  pnpm admin reset-password --email <e-mail>
      Sets a new random password, printed once.`;

// Fictitious local accounts. No password here: each run generates new ones,
// so no credential ever lives in the repo, even a local one.
const LOCAL_ACCOUNTS: { email: string; displayName: string; role: Role }[] = [
  { email: "repondant@vex.local", displayName: "Daniel", role: "responder" },
  { email: "utilisatrice@vex.local", displayName: "Massilva", role: "user" },
];

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      role: { type: "string" },
      email: { type: "string" },
      name: { type: "string" },
    },
  });
  const admin = createAdminClient();

  switch (positionals[0]) {
    case "create-local": {
      assertLocal();
      for (const account of LOCAL_ACCOUNTS) {
        const password = generatePassword();
        await createAccount(admin, { ...account, password });
        console.log(`Created ${account.email} (${account.displayName}, ${account.role}).`);
        console.log(`  Password, shown once: ${password}`);
      }
      return;
    }
    case "create": {
      const role = parseRole(values.role);
      const email = requireOption("email", values.email);
      const displayName = requireOption("name", values.name);
      const password = generatePassword();
      await createAccount(admin, { email, password, displayName, role });
      console.log(`Created ${email} (${displayName}, ${role}).`);
      console.log(`Temporary password, shown once: ${password}`);
      return;
    }
    case "reset-password": {
      const email = requireOption("email", values.email);
      const password = generatePassword();
      await resetPassword(admin, email, password);
      console.log(`New password for ${email}, shown once: ${password}`);
      return;
    }
    default:
      throw new UsageError();
  }
}

class UsageError extends Error {}

function requireOption(name: string, value: string | undefined): string {
  if (value === undefined || value.trim() === "") {
    throw new UsageError(`Missing --${name}.`);
  }
  return value.trim();
}

function parseRole(value: string | undefined): Role {
  if (value === "responder" || value === "user") {
    return value;
  }
  throw new UsageError("--role must be responder or user.");
}

function assertLocal(): void {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://invalid").hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`create-local only runs against the local Supabase, not ${host}.`);
  }
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    if (error.message !== "") console.error(error.message);
    console.error(USAGE);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
