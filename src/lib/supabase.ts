import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client.
 *
 * Uses the secret service-role key, so it must never run in the browser.
 * The "server-only" import above makes the build fail if a client component
 * ever imports this file by mistake.
 */
export function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable.");
  }

  return createClient(url, key, {
    auth: { persistSession: false },
  });
}
