import "server-only";

import { headers } from "next/headers";

// The site's own origin, from the request being served: a notification's
// link must be absolute, and the same code runs locally, on previews and in
// production.
// Behind Vercel, the x-forwarded-* headers carry the public host.
export async function requestOrigin(): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (host === null) throw new Error("The request has no host.");
  const protocol = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return new URL(`${protocol}://${host}`).origin;
}
