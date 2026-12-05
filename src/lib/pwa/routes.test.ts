import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import nextConfig from "../../../next.config";
import { config } from "../../proxy";

// The proxy runs on every path its matcher accepts and sends visitors without
// a session to /login. Installing the app must work before any sign-in.
function proxied(path: string): boolean {
  const [matcher] = config.matcher;
  return new RegExp(`^${matcher}$`).test(path);
}

describe("installing without a session", () => {
  it("leaves the manifest, the service worker and the icons to visitors", () => {
    expect(proxied("/manifest.webmanifest")).toBe(false);
    expect(proxied("/sw.js")).toBe(false);
    expect(proxied("/icons/icon-512.png")).toBe(false);
    expect(proxied("/icons/favicon.svg")).toBe(false);
  });

  it("still guards the pages", () => {
    expect(proxied("/")).toBe(true);
    expect(proxied("/admin")).toBe(true);
    expect(proxied("/c/sw.js-notes")).toBe(true);
  });
});

describe("sw.js headers", () => {
  // The security headers of every route need it.
  beforeAll(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("is never cached, typed as JavaScript and limited to its origin", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const sw = rules.find((rule) => rule.source === "/sw.js");
    expect(Object.fromEntries((sw?.headers ?? []).map(({ key, value }) => [key, value]))).toEqual({
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'",
    });
  });
});
