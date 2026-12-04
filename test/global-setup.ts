import { execFileSync } from "node:child_process";

import type { TestProject } from "vitest/node";

// Reads the URL and keys of the local Supabase (`supabase start`) so no key
// is ever written to a file. Fails early with a clear message otherwise.
export default function setup(project: TestProject) {
  let status: Record<string, string>;
  try {
    const output = execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    // `supabase status -o json` prints a flat object of strings; the fields
    // used below are still checked one by one.
    status = JSON.parse(output) as Record<string, string>;
  } catch {
    throw new Error("Local Supabase is not running. Start it with `supabase start`.");
  }

  const url = status.API_URL;
  const publishableKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  const serviceRoleKey = status.SERVICE_ROLE_KEY;
  if (url === undefined || publishableKey === undefined || serviceRoleKey === undefined) {
    throw new Error("`supabase status` did not return the API URL and keys.");
  }

  project.provide("supabaseEnv", { url, publishableKey, serviceRoleKey });
}

declare module "vitest" {
  export interface ProvidedContext {
    supabaseEnv: { url: string; publishableKey: string; serviceRoleKey: string };
  }
}
