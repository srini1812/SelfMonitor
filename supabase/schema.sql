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
