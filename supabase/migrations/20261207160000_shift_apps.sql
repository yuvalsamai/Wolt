-- One shift can cover several apps at once (e.g. Wolt + תן ביס).
-- Per-app money and deliveries live here; time and km stay on public.shifts.
-- shifts.app_id / earnings / tips_* / deliveries are kept for old rows but the
-- app no longer writes them for new shifts.

create table public.shift_apps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  shift_id uuid not null references public.shifts(id) on delete cascade,
  app_id uuid not null,
  deliveries integer not null default 0 check (deliveries >= 0),
  earnings numeric not null default 0 check (earnings >= 0),
  tips_card numeric not null default 0 check (tips_card >= 0),
  tips_cash numeric not null default 0 check (tips_cash >= 0),
  created_at timestamptz not null default now(),
  unique (shift_id, app_id),
  foreign key (app_id, user_id) references public.apps(id, user_id) on delete restrict
);

create index shift_apps_shift_idx on public.shift_apps (shift_id);
create index shift_apps_user_idx on public.shift_apps (user_id);
create index shift_apps_app_idx on public.shift_apps (app_id);

alter table public.shift_apps enable row level security;

create policy "shift_apps: own rows select" on public.shift_apps
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "shift_apps: own rows insert" on public.shift_apps
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.shifts s where s.id = shift_id and s.user_id = (select auth.uid()))
  );
create policy "shift_apps: own rows update" on public.shift_apps
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "shift_apps: own rows delete" on public.shift_apps
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.shift_apps to authenticated;
