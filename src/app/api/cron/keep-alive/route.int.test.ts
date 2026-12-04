import { afterEach, describe, expect, it, vi } from "vitest";

import * as keepAlive from "@/lib/cron/keep-alive";

import { GET } from "./route";

const SECRET = "un-secret-de-test-assez-long";
const ROUTE_URL = "http://localhost/api/cron/keep-alive";

function call(authorization?: string): Promise<Response> {
  return GET(new Request(ROUTE_URL, authorization === undefined ? {} : { headers: { authorization } }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/cron/keep-alive", () => {
  it("reads Supabase when Vercel calls with the secret", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
  });

  it("answers 401 to anyone else", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer nope")).status).toBe(401);
  });

  it("answers 401 when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("answers 500 and logs when Supabase fails, so Vercel's cron logs show it", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.spyOn(keepAlive, "keepSupabaseAwake").mockResolvedValue({ ok: false, error: "down" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(500);
    expect(log).toHaveBeenCalledWith("cron keep-alive failed", "down");
  });
});
