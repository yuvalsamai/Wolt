-- Wolt courier tracker: apps + shifts, per user, with RLS.
-- First version. Lines marked GUESS are assumptions to confirm with Yuvi.

-- ============================================================
-- apps: the delivery apps a courier works for (Wolt, Tenbis, Mishloha, custom)
-- ============================================================
create table public.apps (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  color       text not null default '#00C2E8' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_default  boolean not null default false,   -- true for the 3 apps seeded at signup
  archived    boolean not null default false,   -- hide an app without losing its shifts
  created_at  timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)                          -- lets shifts check the app is the user's own
);

-- ============================================================
-- shifts: one row per shift. ended_at null = shift is running (clock in/out).
-- Manual entry just fills started_at + ended_at at once.
-- ============================================================
create table public.shifts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  app_id      uuid not null,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  km          numeric(7,1) not null default 0 check (km >= 0),
  deliveries  integer      not null default 0 check (deliveries >= 0),
  earnings    numeric(10,2) not null default 0 check (earnings >= 0),  -- base pay from the app (before tips), ILS. GUESS: one total per shift, not per delivery
  tips_card   numeric(10,2) not null default 0 check (tips_card >= 0),
  tips_cash   numeric(10,2) not null default 0 check (tips_cash >= 0),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at),
  check (ended_at is null or ended_at - started_at <= interval '24 hours'),  -- GUESS: no shift longer than 24h
  foreign key (app_id, user_id) references public.apps(id, user_id) on delete restrict
);

-- GUESS: only one running shift per user at a time (across all apps).
create unique index shifts_one_active_per_user on public.shifts (user_id) where ended_at is null;
create index shifts_user_started_idx on public.shifts (user_id, started_at desc);
create index shifts_app_idx on public.shifts (app_id);

-- keep updated_at fresh
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger shifts_set_updated_at before update on public.shifts
for each row execute function public.set_updated_at();

-- ============================================================
-- Row level security: each user sees and edits only their own rows
-- ============================================================
alter table public.apps   enable row level security;
alter table public.shifts enable row level security;

create policy "apps: own rows select" on public.apps for select to authenticated using ((select auth.uid()) = user_id);
create policy "apps: own rows insert" on public.apps for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "apps: own rows update" on public.apps for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apps: own rows delete" on public.apps for delete to authenticated using ((select auth.uid()) = user_id);

create policy "shifts: own rows select" on public.shifts for select to authenticated using ((select auth.uid()) = user_id);
create policy "shifts: own rows insert" on public.shifts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "shifts: own rows update" on public.shifts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "shifts: own rows delete" on public.shifts for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================
-- Seed Wolt / Tenbis / Mishloha for every new user
-- GUESS: Hebrew names and brand-ish colors; user can rename or archive.
-- ============================================================
create or replace function public.seed_default_apps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.apps (user_id, name, color, is_default) values
    (new.id, 'וולט',    '#00C2E8', true),
    (new.id, 'תן ביס',  '#FF8000', true),
    (new.id, 'משלוחה',  '#E6007E', true)
  on conflict (user_id, name) do nothing;
  return new;
end $$;

revoke execute on function public.seed_default_apps() from public, anon, authenticated;

create trigger on_auth_user_created_seed_apps
after insert on auth.users
for each row execute function public.seed_default_apps();

-- ============================================================
-- Stats view: per-shift numbers the stats screen needs.
-- security_invoker so RLS of the caller applies.
-- ============================================================
create view public.shift_stats with (security_invoker = true) as
select
  s.id,
  s.user_id,
  s.app_id,
  a.name  as app_name,
  a.color as app_color,
  s.started_at,
  s.ended_at,
  round(extract(epoch from (s.ended_at - s.started_at)) / 3600.0, 2) as hours,
  s.km,
  s.deliveries,
  s.earnings,
  s.tips_card,
  s.tips_cash,
  s.earnings + s.tips_card + s.tips_cash as total,
  case when s.km > 0 then round((s.earnings + s.tips_card + s.tips_cash) / s.km, 2) end as per_km,
  case when s.ended_at is not null and s.ended_at > s.started_at
       then round((s.earnings + s.tips_card + s.tips_cash)
                  / (extract(epoch from (s.ended_at - s.started_at)) / 3600.0), 2) end as per_hour,
  case when s.deliveries > 0 then round((s.earnings + s.tips_card + s.tips_cash) / s.deliveries, 2) end as per_delivery
from public.shifts s
join public.apps a on a.id = s.app_id;

grant select, insert, update, delete on public.apps, public.shifts to authenticated;
grant select on public.shift_stats to authenticated;

-- seed defaults for users that already exist
insert into public.apps (user_id, name, color, is_default)
select u.id, v.name, v.color, true from auth.users u
cross join (values ('וולט','#00C2E8'),('תן ביס','#FF8000'),('משלוחה','#E6007E')) v(name,color)
on conflict (user_id, name) do nothing;
