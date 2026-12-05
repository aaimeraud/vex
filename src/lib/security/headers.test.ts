import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, securityHeaders } from "./headers";

function directives(policy: string): Record<string, string> {
  return Object.fromEntries(
    policy.split("; ").map((directive) => {
      const [name = "", ...values] = directive.split(" ");
      return [name, values.join(" ")];
    }),
  );
}

describe("contentSecurityPolicy", () => {
  const production = directives(
    contentSecurityPolicy({ supabaseUrl: "https://abcd.supabase.co", development: false }),
  );

  it("allows the site itself and Supabase, nothing else", () => {
    expect(production).toEqual({
      "default-src": "'self'",
      "script-src": "'self' 'unsafe-inline'",
      "style-src": "'self' 'unsafe-inline'",
      "img-src": "'self' data: blob: https://abcd.supabase.co/storage/v1/",
      "connect-src": "'self' https://abcd.supabase.co wss://abcd.supabase.co",
      "worker-src": "'self'",
      "manifest-src": "'self'",
      "object-src": "'none'",
      "base-uri": "'self'",
      "form-action": "'self'",
      "frame-ancestors": "'none'",
      "upgrade-insecure-requests": "",
    });
  });

  it("adds eval and the hot reload socket in development only", () => {
    const development = directives(
      contentSecurityPolicy({ supabaseUrl: "http://127.0.0.1:54321", development: true }),
    );
    expect(development["script-src"]).toBe("'self' 'unsafe-inline' 'unsafe-eval'");
    expect(development["connect-src"]).toBe("'self' http://127.0.0.1:54321 ws://127.0.0.1:54321 ws:");
    // Locally, Supabase is plain http: upgrading would break it.
    expect(development).not.toHaveProperty("upgrade-insecure-requests");
  });
});

describe("securityHeaders", () => {
  it("sends the CSP in observation mode, with the other headers", () => {
    const headers = Object.fromEntries(
      securityHeaders({ supabaseUrl: "https://abcd.supabase.co", development: false }).map(({ key, value }) => [
        key,
        value,
      ]),
    );
    expect(Object.keys(headers)).toEqual([
      "Content-Security-Policy-Report-Only",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "X-Frame-Options",
      "Cross-Origin-Opener-Policy",
      "Cross-Origin-Resource-Policy",
    ]);
    expect(headers).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "X-Frame-Options": "DENY",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-site",
    });
  });
});
