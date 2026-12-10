import "server-only";
import { createHmac } from "node:crypto";
import { getSupabase } from "@/lib/supabase";

/**
 * Per-visitor rate limiting, so one visitor (or a script) can't use up the
 * demo's AI quota or guess the upload password.
 *
 * Counts live in Supabase, not in memory: on Vercel every request can run on a
 * different server instance, so an in-memory counter would see only part of
 * the traffic. Visitors are identified by a keyed hash of their IP address; the
 * address itself is never stored.
 */

export type Limit = { name: string; max: number; windowSeconds: number };

export const CHAT_LIMITS: Limit[] = [
  { name: "chat-minute", max: 10, windowSeconds: 60 },
  { name: "chat-day", max: 60, windowSeconds: 24 * 60 * 60 },
];

export const LOGIN_LIMITS: Limit[] = [{ name: "login", max: 5, windowSeconds: 15 * 60 }];

export type RateLimitResult = { ok: true } | { ok: false; limit: Limit; retryAfterSeconds: number };

/**
 * Counts this request against each limit. If the check itself fails (e.g. the
 * database is unreachable), the request is allowed: a broken counter should
 * not take the whole site down.
 */
export async function checkRateLimit(visitor: string, limits: Limit[]): Promise<RateLimitResult> {
  try {
    const counts = await Promise.all(
      limits.map(async (limit) => {
        const { data, error } = await getSupabase().rpc("hit_rate_limit", {
          p_key: `${limit.name}:${visitor}`,
          p_window_seconds: limit.windowSeconds,
        });
        if (error) throw new Error(error.message);
        return Number(data);
      }),
    );
    const exceeded = limits.find((limit, i) => counts[i] > limit.max);
    if (!exceeded) return { ok: true };
    return { ok: false, limit: exceeded, retryAfterSeconds: secondsUntilWindowEnds(exceeded.windowSeconds) };
  } catch (err) {
    console.error("Rate limit check failed, allowing the request:", err);
    return { ok: true };
  }
}

/** Windows are aligned to the clock (as in the database function), e.g. each full minute. */
function secondsUntilWindowEnds(windowSeconds: number): number {
  const now = Math.floor(Date.now() / 1000);
  return windowSeconds - (now % windowSeconds);
}

/**
 * An anonymous id for the visitor, from their IP address. Vercel sets these
 * headers itself, so visitors can't fake them to dodge the limits.
 */
export function visitorId(headers: Headers): string {
  const ip =
    headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  // Keyed with a server secret, so the hash can't be reversed by trying every IP address.
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "rate-limit";
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}

/** A friendly explanation for a visitor who hit a limit. */
export function rateLimitMessage(result: Extract<RateLimitResult, { ok: false }>): string {
  const minutes = Math.ceil(result.retryAfterSeconds / 60);
  switch (result.limit.name) {
    case "chat-minute":
      return `You're sending messages very quickly. Please wait ${result.retryAfterSeconds} seconds and try again.`;
    case "chat-day":
      return `You've reached today's limit of ${result.limit.max} questions for this demo. Please come back tomorrow.`;
    default:
      return `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`;
  }
}
