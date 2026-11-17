# Cloud sync (Supabase, open source, free tier)

Naal Plan keeps all data on your device and, if you sign in, syncs one private JSON snapshot to a Supabase project. Row-level security means each account can read and write only its own row.

The backend is already created and wired into `www/config.js` (project `naal-plan`; tables `public.snapshots` and `public.ai_usage`, see `supabase/schema.sql`). The URL and publishable key in `config.js` are public by design.

## One setting to change (recommended, 1 minute)
Supabase → project **naal-plan** → **Authentication → Sign In / Providers → Email** → turn **Confirm email** OFF.
- OFF: *Create account* signs you in immediately.
- ON (default): *Create account* sends a confirmation email first; the app tells you to confirm and then sign in. The confirmation link opens the project's Site URL, so set **Authentication → URL Configuration → Site URL** to wherever the app is hosted.

## Using it
Settings → Cloud sync → enter email + password (8+ chars) → **Create account** (first time) or **Sign in**.
On a new phone: first-run screen → **Restore from cloud** → sign in.

## Good to know
- Free tier projects pause after about a week without activity; regular syncing counts as activity. A paused project can be restored from the dashboard.
- Data is stored as readable JSON in your own Supabase project (not end-to-end encrypted). Client-side encryption is a possible later add-on.
- Sync merges changes record by record (latest edit wins, deletions remembered), so using several devices is safe.
- Works in the Chrome PWA and inside the Android APK (plain HTTPS, no special sign-in plugin).

## Schema (already applied)
```sql
create table public.snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null, version bigint not null default 1, updated_at timestamptz not null default now());
alter table public.snapshots enable row level security;
-- select / insert / update / delete policies: (select auth.uid()) = user_id
```
