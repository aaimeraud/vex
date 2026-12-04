import { isCronRequest } from "@/lib/cron/authorize";
import { keepSupabaseAwake } from "@/lib/cron/keep-alive";

// Called once a day by Vercel Cron (vercel.json). GET handlers are not
// cached by default; this says so explicitly, since a cached answer would
// never reach the database.
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (!isCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await keepSupabaseAwake();
  if (!result.ok) {
    // A 500 shows in Vercel's cron logs; the cause stays in the server logs.
    console.error("cron keep-alive failed", result.error);
    return new Response("Keep-alive failed", { status: 500 });
  }
  return new Response("OK");
}
