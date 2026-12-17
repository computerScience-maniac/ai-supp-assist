import { handleKeepAwake } from "@/lib/keep-awake";
import { getSupabase } from "@/lib/supabase";

/**
 * Called once a day by a Vercel cron job (vercel.json) so the free Supabase
 * project isn't paused for inactivity. One tiny query; no AI call.
 */
export async function GET(request: Request) {
  return handleKeepAwake(request.headers.get("authorization"), process.env.CRON_SECRET, async () => {
    const { error } = await getSupabase().from("documents").select("id").limit(1);
    if (error) throw new Error(error.message);
  });
}
