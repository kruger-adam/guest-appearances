# Guest appearances

A private podcast feed of new episodes where the people you follow are actually the guest, not just the topic.

> Built with Claude Code (Claude Opus 5.5) in December 2026. The code and parts of this README were written with AI and may contain errors.

## Why I built this

This has been a long-standing problem I've tried to solve. When I want to see if a certain guest, for example Dario Amodei, has come on any podcast recently, I search Apple Podcasts, Pocket Casts or Spotify, and none of them show me. None of them sort by recency, so it's very hard to tell when new episodes have come out.

Keyword alerts don't fix it either, because most new episodes that mention a well-known person are other people talking about them. In a test on two weeks of December 2026, 33 new Apple Podcasts episodes named Dario Amodei, and only 2 were new interviews with him (both parts of one 60 Minutes interview).

## How it works

1. You list people on a small web page. As you type, it suggests names from [Wikidata](https://www.wikidata.org) so the spelling is right, and it checks the name against Apple Podcasts (a misspelled name finds nothing, which looks the same as no appearances).
2. Once a day, a job searches Apple Podcasts for each name and surname and keeps new episodes whose title or description names the person.
3. Claude reads each episode's show, title, description and length, and keeps the real appearances (interviews, panels, debates, talks). It drops episodes that only discuss the person, reposts of someone else's interview, essay readings, AI-generated recaps, and the person's own show. Copies of the same interview posted on several feeds are collapsed into one.
4. Real appearances go into a private RSS feed. Subscribe to it in Pocket Casts (or any podcast app) and they show up like episodes of any other show, with the original show's name in each title. Episodes Claude can't call are marked "(unsure)".

**How well it sorts:** on 93 Apple Podcasts episodes that mention Dario Amodei, Claude Sonnet agreed with my hand labels on 92. It caught all 22 real appearances and counted none of the commentary as one.

**Limits**
- Apple's search returns about 100 results per query, so people with very heavy coverage can lose some episodes. Extra searches (a surname, another spelling) help.
- It only sees Apple Podcasts, and it judges from the episode text, not the audio. An interview whose title and description never name the guest won't be found.
- Audio plays from the original show's servers, so the show still gets the download.

## Run your own

You need a Supabase project (the free tier is fine), somewhere to host a Next.js app (Vercel works), and a computer signed in to [Claude Code](https://claude.com/claude-code) for the daily job.

**Try the sorting first, no setup needed:**

```sh
python3 pipeline/run.py --try "Dario Amodei" --try "Yoshua Bengio" --days 14
```

(Set `claude_bin` in `pipeline/config.json` if `claude` isn't on your PATH.)

1. **Database.** In the Supabase SQL editor, run `supabase/migrations/001_guest_appearances.sql`. Then make a job secret and store only its SHA-256 in the database:
   ```sh
   SECRET=$(openssl rand -hex 32)
   security add-generic-password -a "$USER" -s guest-appearances-job-secret -w "$SECRET"  # macOS Keychain
   printf %s "$SECRET" | shasum -a 256  # put this hash in the insert at the end of the SQL file
   ```
   Not on a Mac? Skip the Keychain line and set `GA_JOB_SECRET` for the job instead.
2. **Web app.** Deploy this repo with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` set. Create your user under Authentication > Users in Supabase, sign in, add people, and copy your feed link. For email sign-in links, also add `https://YOUR-DOMAIN/**` under Authentication > URL Configuration > Redirect URLs.
3. **Daily job.** Copy `pipeline/config.example.json` to `pipeline/config.json` and fill in the Supabase URL and anon key. Check it with `python3 pipeline/run.py --dry-run`, then schedule `pipeline/run.sh`. There's a launchd example in `pipeline/`; cron works too.

**Cost:** the daily job runs on your Claude plan through Claude Code. At API prices, sorting with Sonnet works out to roughly 2 cents per person per week.
