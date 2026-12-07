import { timingSafeEqual } from "node:crypto";

// Vercel calls a cron path with `Authorization: Bearer <CRON_SECRET>`.
// Anyone else who finds the URL gets a 401.

/** True when `header` is exactly "Bearer <secret>" and a secret is set. */
export function isCronRequest(header: string | null, secret: string | undefined): boolean {
  if (header === null || secret === undefined || secret === "") return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  // Same length first: timingSafeEqual throws otherwise. Comparing in
  // constant time keeps the secret from leaking through response times.
  return received.length === expected.length && timingSafeEqual(received, expected);
}
