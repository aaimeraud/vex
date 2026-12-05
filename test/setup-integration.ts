import { inject, vi } from "vitest";

import { cookieJar } from "./cookie-jar";

// Point the app's Supabase clients at the local stack.
const env = inject("supabaseEnv");
process.env.NEXT_PUBLIC_SUPABASE_URL = env.url;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = env.publishableKey;
process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;

// Server Actions read the session from `cookies()`. Outside a request, the
// in-memory cookie jar plays the browser's part.
// The request's host gives notifications their absolute links.
vi.mock("next/headers", () => ({
  cookies: async () => cookieJar,
  headers: async () => new Headers({ host: "vex.test", "x-forwarded-proto": "https" }),
}));
