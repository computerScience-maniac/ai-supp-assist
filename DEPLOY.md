# Deploying to Vercel

The live demo runs on Vercel (the Next.js app) and Supabase (database and search).
This takes about 15 minutes. You need accounts on GitHub, Vercel and Supabase, and
the five values from your `.env.local`.

## 1. Update the database (Supabase)

`supabase/schema.sql` now also creates the answer cache and the rate-limit counter.
It is safe to run again on the database you already use.

1. Open your project on [supabase.com](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Paste the whole content of `supabase/schema.sql` and click **Run**. It should say "Success. No rows returned".
3. Check: **Table Editor** now lists `answer_cache` and `rate_limits` (both empty) next to `documents` and `chunks`.

## 2. Put the code on GitHub

1. On [github.com/new](https://github.com/new), create a repository, e.g. `ai-support-assistant`.
   Public if you want clients to read the code. Do **not** add a README, .gitignore or license (the repo has them).
2. In the project folder, run the two commands GitHub shows under "…or push an existing repository":
   ```
   git remote add origin https://github.com/<your-username>/ai-support-assistant.git
   git push -u origin main
   ```
3. Check on GitHub that **no** `.env.local` file is in the repository (only `.env.example`).
   `.gitignore` excludes it, but it is worth a look: it holds your secret keys.

## 3. Create the Vercel project

1. On [vercel.com](https://vercel.com), sign in with GitHub, then **Add New… → Project**.
2. Find the repository in the list and click **Import**. If it isn't listed, click
   **Adjust GitHub App Permissions** and give Vercel access to it.
3. Leave Framework Preset (**Next.js**), Root Directory and build settings as they are.
4. Open **Environment Variables** and add these five, with the values from your `.env.local`:

   | Name | Value |
   |------|-------|
   | `GEMINI_API_KEY` | your Gemini key |
   | `SUPABASE_URL` | `https://<project>.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service-role (secret) key |
   | `UPLOAD_PASSWORD` | the upload password |
   | `CRON_SECRET` | the keep-awake secret (a long random string) |

   In `.env.local`, a `$` in the password is written as `\$`. In Vercel, type it as a plain `$`.
5. Click **Deploy** and wait for "Congratulations" (about 1 to 2 minutes).

## 4. Put the app next to the database

Answers are faster when the app runs in the same region as Supabase.

The function region is set in `vercel.json` (`"regions": ["fra1"]`, Frankfurt), to match
the Supabase project in Central EU (Frankfurt), `eu-central-1`. This file takes priority over
the region chosen in the Vercel dashboard.

If the Supabase project moves to another region, change `regions` in `vercel.json` to the
closest Vercel region (for example `dub1` for West EU (Ireland), `iad1` for US East), then
commit and push. Pushing to `main` redeploys the app.

## 5. Check the live site

Open the `….vercel.app` address Vercel gives you, then:

- Ask "Can I get a refund after 20 days?": an answer with sources (the brief's "done" test).
- Click an example question in a **new** conversation, twice. The second time the answer appears at once:
  it comes from the answer cache. In Supabase, `answer_cache` now has a row.
- Open `/upload`, enter a wrong password 6 times: the 6th says "Too many attempts". After 15 minutes
  you can try again (or delete the `login:…` rows in `rate_limits`).
- In Vercel: your project → **Logs** shows server errors, if any.

From now on, every `git push` to `main` deploys automatically.

## 6. Keep the database awake

Supabase pauses a free project after a week without activity. A Vercel cron job (in `vercel.json`)
calls `/api/keep-awake` once a day at 06:00 UTC; it runs a few small database queries (three reads, one write) and never calls Gemini.
Vercel sends `CRON_SECRET` with the request, and the route refuses every other caller.

- Cron jobs run only on the production deployment. On the Hobby plan they run once a day, at some
  time within the scheduled hour.
- Check it: your project → **Settings → Cron Jobs** lists `/api/keep-awake`. **Run** starts it now;
  its result appears in **Logs** (filter by `/api/keep-awake`, status 200).
- Vercel keeps logs only for a short time, so each run also counts itself in the database. In the Supabase
  SQL Editor: `select * from rate_limits where key = 'keep-awake' order by window_start desc;` shows one row
  per day the job ran (rows older than two days are cleaned up now and then).
- Opening `/api/keep-awake` in a browser should say "Not authorized." (401): only Vercel may call it.

## Limits and costs

- **Gemini free tier:** the daily request quota is per Google Cloud project and resets at midnight
  Pacific time. When it runs out, the chat says so politely, and the example questions keep working
  from the cache. For more capacity, enable billing on the same Google project (AI Studio →
  **Get API key** → your project → **Set up billing**) and set a budget alert in Google Cloud.
- **Per visitor:** 10 questions a minute and 60 a day, and 5 upload logins every 15 minutes.
  Change them in `src/lib/rate-limit.ts`.
- **Vercel Hobby** (free) is meant for personal, non-commercial projects, which a portfolio demo is.
