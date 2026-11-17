-- Naal Plan cloud sync: one private JSON snapshot per user, protected by row-level security.
create table if not exists public.snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.snapshots enable row level security;

create policy "own row select" on public.snapshots for select to authenticated using ((select auth.uid()) = user_id);
create policy "own row insert" on public.snapshots for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own row update" on public.snapshots for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own row delete" on public.snapshots for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.touch_snapshot() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger snapshots_touch before update on public.snapshots for each row execute function public.touch_snapshot();

-- AI daily usage limit (used by the `ai` edge function). No policies on purpose:
-- only the security-definer function below touches this table.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;

create or replace function public.ai_hit(max_per_day int default 60) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c int;
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = public.ai_usage.n + 1
  returning n into c;
  return c <= greatest(1, least(max_per_day, 500));
end $$;
revoke all on function public.ai_hit(int) from public, anon;
grant execute on function public.ai_hit(int) to authenticated;
