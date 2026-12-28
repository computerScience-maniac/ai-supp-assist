import { handleKeepAwake } from "@/lib/keep-awake";
import { getSupabase } from "@/lib/supabase";

/** Tables to read, with a small column of each. */
const READS = [
  ["documents", "id"],
  ["chunks", "id"],
  ["answer_cache", "question"],
] as const;
const ONE_DAY_SECONDS = 24 * 60 * 60;

/**
 * Called once a day by a Vercel cron job (vercel.json) so the free Supabase
 * project isn't paused for inactivity. A few small queries; no AI call.
 */
export async function GET(request: Request) {
  return handleKeepAwake(request.headers.get("authorization"), process.env.CRON_SECRET, async () => {
    const db = getSupabase();

    // Real reads on real tables.
    for (const [table, column] of READS) {
      const { error } = await db.from(table).select(column).limit(1);
      if (error) throw new Error(`${table}: ${error.message}`);
    }

    // One write. It also leaves a "keep-awake" row per day in rate_limits, which
    // shows that the job ran after Vercel's own logs are gone.
    const { data, error } = await db.rpc("hit_rate_limit", {
      p_key: "keep-awake",
      p_window_seconds: ONE_DAY_SECONDS,
    });
    if (error) throw new Error(`hit_rate_limit: ${error.message}`);
    console.log(`Keep-awake ping succeeded (run ${data} today, UTC).`);
  });
}
