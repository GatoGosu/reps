-- Reps app — run once in Supabase: SQL Editor → New query → paste → Run

create table if not exists public.entries (
  id       text primary key,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  t        bigint not null,                       -- timestamp, ms since epoch
  ex       text not null check (ex in ('pushups', 'squats')),
  n        int  not null check (n > 0 and n < 10000)
);
create index if not exists entries_user_t on public.entries (user_id, t);

create table if not exists public.settings (
  user_id  uuid primary key default auth.uid() references auth.users on delete cascade,
  goals    jsonb not null default '{"pushups":50,"squats":50}'
);

-- Expose the tables to the Data API for signed-in users only (needed when
-- "Grant API access to new tables automatically" is off). Anonymous gets nothing.
revoke all on public.entries, public.settings from anon;
grant select, insert, update, delete on public.entries, public.settings to authenticated;

-- Row Level Security: each user only sees and edits their own rows
alter table public.entries  enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
