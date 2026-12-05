// The security headers of every response (next.config.ts). Pure, so the
// policy is tested without a server. Each one is explained in
// content/docs/securite.mdx.

export type HeaderSettings = {
  /** NEXT_PUBLIC_SUPABASE_URL: the API, Realtime and Storage. */
  supabaseUrl: string;
  /** `next dev`: hot reload needs eval and its own socket. */
  development: boolean;
};

export type Header = { key: string; value: string };

/**
 * The Content Security Policy: the site, Supabase, and nothing else.
 * 'unsafe-inline' stays for scripts and styles: Next.js inlines its own
 * bootstrap scripts, and a nonce would make every page dynamic.
 */
export function contentSecurityPolicy({ supabaseUrl, development }: HeaderSettings): string {
  const supabase = new URL(supabaseUrl);
  // Realtime: the same host, over a WebSocket (wss next to https).
  const realtime = `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}`;
  // Locally Supabase is plain http: upgrading its requests would break it.
  const upgrade: [string, ...string[]][] = development ? [] : [["upgrade-insecure-requests"]];
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    ["script-src", "'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    // Photos come from Storage (its path only); data: and blob: for resized previews.
    ["img-src", "'self'", "data:", "blob:", `${supabase.origin}/storage/v1/`],
    ["connect-src", "'self'", supabase.origin, realtime, ...(development ? ["ws:"] : [])],
    ["worker-src", "'self'"],
    ["manifest-src", "'self'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
    ...upgrade,
  ];
  return directives.map((directive) => directive.join(" ")).join("; ");
}

export function securityHeaders(settings: HeaderSettings): Header[] {
  return [
    // Observation first: violations show in the console, nothing is blocked.
    // It becomes Content-Security-Policy at the acceptance ticket.
    { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy(settings) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    // Older browsers' frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-site" },
  ];
}
