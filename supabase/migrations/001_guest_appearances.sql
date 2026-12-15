-- Guest appearances: tables and functions.
-- Every name starts with ga_ so it can share a Supabase project with another app.
-- Run once in the Supabase SQL editor. Then set the job secret (see the end of this file).

create extension if not exists pgcrypto with schema extensions;

-- People each user follows. person_key is the shared key across users.
create table if not exists public.ga_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 80),
  person_key text generated always as (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) stored,
  extra_queries text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, person_key)
);
alter table public.ga_people enable row level security;
drop policy if exists "ga_people: own rows" on public.ga_people;
create policy "ga_people: own rows" on public.ga_people
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- One private feed per user. The token is the secret part of the feed URL.
create table if not exists public.ga_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table public.ga_feeds enable row level security;
drop policy if exists "ga_feeds: read own" on public.ga_feeds;
create policy "ga_feeds: read own" on public.ga_feeds for select using (auth.uid() = user_id);

-- Every episode the job has looked at, per person, with its label.
-- Shared across users: an episode is classified once per person, whoever follows them.
create table if not exists public.ga_episodes (
  person_key text not null,
  track_id bigint not null,
  label text not null check (label in ('guest', 'unsure', 'repost', 'about', 'own_show', 'duplicate')),
  why text,
  show text not null,
  title text not null,
  description text,
  audio_url text,
  apple_url text,
  published_at timestamptz not null,
  duration_secs int,
  found_at timestamptz not null default now(),
  primary key (person_key, track_id)
);
alter table public.ga_episodes enable row level security;  -- no policies: functions below only

create table if not exists public.ga_search_state (
  person_key text primary key,
  last_checked_at timestamptz not null
);
alter table public.ga_search_state enable row level security;  -- no policies

create table if not exists public.ga_config (
  key text primary key,
  value text not null
);
alter table public.ga_config enable row level security;  -- no policies

-- Feed contents for a feed token (used by the public feed URL).
create or replace function public.ga_feed_items(p_token text)
returns table (
  person_name text, person_key text, track_id bigint, label text, why text, show text,
  title text, description text, audio_url text, apple_url text,
  published_at timestamptz, duration_secs int
)
language sql stable security definer set search_path = public as $$
  select p.name, e.person_key, e.track_id, e.label, e.why, e.show, e.title, e.description,
         e.audio_url, e.apple_url, e.published_at, e.duration_secs
  from ga_feeds f
  join ga_people p on p.user_id = f.user_id
  join ga_episodes e on e.person_key = p.person_key
  where f.token = p_token
    and e.label in ('guest', 'unsure')
    and e.published_at >= p.created_at - interval '30 days'
  order by e.published_at desc
  limit 300;
$$;

-- The signed-in user's feed token, created on first call.
create or replace function public.ga_my_feed()
returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into ga_feeds (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select token into t from ga_feeds where user_id = auth.uid();
  return t;
end $$;

-- Job functions. The daily job calls these with the public anon key plus a secret;
-- only the secret's SHA-256 is stored here.
create or replace function public.ga_job_check(p_secret text)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from ga_config
    where key = 'job_secret_sha256'
      and value = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  );
$$;

create or replace function public.ga_job_people(p_secret text)
returns table (person_key text, name text, extra_queries text[], last_checked_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not ga_job_check(p_secret) then raise exception 'bad job secret'; end if;
  return query
    select k.person_key, k.name, coalesce(q.queries, '{}'::text[]), s.last_checked_at
    from (select gp.person_key, min(gp.name) as name from ga_people gp group by gp.person_key) k
    left join lateral (
      select array_agg(distinct x) as queries
      from ga_people p2, unnest(p2.extra_queries) x
      where p2.person_key = k.person_key and btrim(x) <> ''
    ) q on true
    left join ga_search_state s on s.person_key = k.person_key;
end $$;

create or replace function public.ga_job_known(p_secret text, p_person_key text, p_since timestamptz)
returns table (track_id bigint, label text, title text, show text, published_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not ga_job_check(p_secret) then raise exception 'bad job secret'; end if;
  return query
    select e.track_id, e.label, e.title, e.show, e.published_at
    from ga_episodes e
    where e.person_key = p_person_key and e.published_at >= p_since;
end $$;

create or replace function public.ga_job_save(p_secret text, p_rows jsonb, p_checked jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not ga_job_check(p_secret) then raise exception 'bad job secret'; end if;
  insert into ga_episodes (person_key, track_id, label, why, show, title, description,
                           audio_url, apple_url, published_at, duration_secs)
  select r.person_key, r.track_id, r.label, r.why, r.show, r.title, r.description,
         r.audio_url, r.apple_url, r.published_at, r.duration_secs
  from jsonb_to_recordset(p_rows) as r(
    person_key text, track_id bigint, label text, why text, show text, title text,
    description text, audio_url text, apple_url text, published_at timestamptz, duration_secs int)
  on conflict (person_key, track_id) do update set label = excluded.label, why = excluded.why;
  get diagnostics n = row_count;
  insert into ga_search_state (person_key, last_checked_at)
  select x, now() from jsonb_array_elements_text(p_checked) x
  on conflict (person_key) do update set last_checked_at = excluded.last_checked_at;
  return n;
end $$;

revoke all on function public.ga_job_check(text) from public, anon, authenticated;
revoke all on function public.ga_my_feed() from public, anon;
grant execute on function public.ga_my_feed() to authenticated;
grant execute on function public.ga_feed_items(text) to anon, authenticated;
grant execute on function public.ga_job_people(text) to anon;
grant execute on function public.ga_job_known(text, text, timestamptz) to anon;
grant execute on function public.ga_job_save(text, jsonb, jsonb) to anon;

-- Job secret: store only its SHA-256 (64 hex characters). Generate the secret yourself,
-- keep it out of the repo, and run:
-- insert into public.ga_config (key, value) values ('job_secret_sha256', '<sha256 hex of your secret>')
--   on conflict (key) do update set value = excluded.value;
