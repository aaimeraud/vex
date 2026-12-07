import { createServerClient } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { homePathFor, roleFromClaims } from "@/lib/auth/role";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

// Comfort only: refreshes the session cookies and sends visitors to the
// right page early. The real checks are in the server layouts, the Server
// Actions and RLS: never rely on this file for security.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl(),
    supabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // getClaims() also refreshes an expired session. Nothing may run between
  // createServerClient and this call.
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null && !isAuthSessionMissingError(error)) {
    console.error("proxy: getClaims failed", error.code ?? error.message);
  }

  // Only page navigations are redirected. A Server Action is a POST to the
  // current page (landingPath() runs from /login right after sign-in) and
  // must reach its handler, not a redirect.
  if (request.method !== "GET") {
    return response;
  }

  const onLogin = request.nextUrl.pathname === "/login";

  if (data === null && !onLogin) {
    return redirectKeepingCookies(request, response, "/login");
  }
  if (data !== null && onLogin) {
    return redirectKeepingCookies(request, response, homePathFor(roleFromClaims(data.claims)));
  }
  return response;
}

function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  for (const cookie of from.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}

export const config = {
  // Everything but Next.js assets, static files, the public docs site
  // (/docs: no session, no Supabase), the cron (checks its own secret), and
  // what installing the app fetches before any sign-in: the manifest and
  // the service worker (the icons are images, already left out).
  matcher: [
    "/((?!_next/static|_next/image|docs(?:/|$)|api/cron/|favicon.ico|manifest\\.webmanifest$|sw\\.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
