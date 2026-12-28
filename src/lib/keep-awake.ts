import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Daily keep-awake ping (see the cron job in vercel.json and
 * app/api/keep-awake/route.ts).
 *
 * Supabase pauses free projects after a week without activity. Once a day,
 * Vercel calls the route, which runs a few small database queries. It never calls
 * the AI provider, so it costs no AI quota.
 *
 * Vercel sends "Authorization: Bearer <CRON_SECRET>" with cron requests; any
 * other caller is refused.
 */

/** Compares in constant time, so the secret can't be guessed one character at a time. */
function sameSecret(a: string, b: string): boolean {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

export async function handleKeepAwake(
  authorization: string | null,
  secret: string | undefined,
  ping: () => Promise<void>,
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (!secret) {
    console.error("Keep-awake ping refused: CRON_SECRET is not set.");
    return Response.json({ ok: false, error: "Not configured." }, { status: 500, headers });
  }
  if (!authorization || !sameSecret(authorization, `Bearer ${secret}`)) {
    return Response.json({ ok: false, error: "Not authorized." }, { status: 401, headers });
  }
  try {
    await ping();
    return Response.json({ ok: true }, { headers });
  } catch (err) {
    console.error("Keep-awake ping failed:", err);
    return Response.json({ ok: false, error: "Database query failed." }, { status: 502, headers });
  }
}
