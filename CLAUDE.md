@AGENTS.md

# Guest appearances

- Web app: Next.js 16 (App Router, `src/proxy.ts` instead of middleware), Supabase auth + Postgres.
- Database objects all start with `ga_` because they share a Supabase project with another app. Schema: `supabase/migrations/`. Feed and job access go through security-definer functions; the `ga_episodes` table has no RLS policies on purpose.
- Daily job: `pipeline/run.py` (stdlib Python), run by launchd through `pipeline/run.sh`. It calls the Claude Code CLI headless to label episodes. Prompt: `pipeline/classify_prompt.md`.
- Never commit `pipeline/config.json`, logs, state, or the job secret.
