-- Vehicle + fuel settings per user, and a monthly fuel price table.
-- First version. Lines marked GUESS are assumptions to confirm with Yuvi.

-- ============================================================
-- profiles: one row per user. Created on first save from the account page.
-- ============================================================
create table public.profiles (
  user_id        uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  vehicle        text not null default 'car'
                 check (vehicle in ('bicycle', 'motorcycle', 'car')),
  -- GUESS: consumption is stored the Israeli way, km per liter (e.g. car 14, motorcycle 30).
  -- null = not set yet. Ignored for bicycle.
  km_per_liter   numeric(5,1) check (km_per_liter is null or (km_per_liter > 0 and km_per_liter <= 200)),
  -- Optional manual fuel price (₪ per liter). null = use the latest price from fuel_prices.
  fuel_price_override numeric(5,2) check (fuel_price_override is null or fuel_price_override > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
create policy "profiles: own row select" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles: own row insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles: own row update" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.profiles to authenticated;

-- ============================================================
-- fuel_prices: official monthly max price of 95 octane, self service, incl. VAT.
-- Read-only for users; filled by hand now, later by a scheduled sync.
-- ============================================================
create table public.fuel_prices (
  valid_from     date primary key,             -- first day the price applies
  price_per_liter numeric(5,2) not null check (price_per_liter > 0),
  source         text,
  created_at     timestamptz not null default now()
);

alter table public.fuel_prices enable row level security;
create policy "fuel_prices: read for all signed in" on public.fuel_prices for select to authenticated using (true);
grant select on public.fuel_prices to authenticated;

-- Dec 2026: 7.61 ₪ (Nov 2026: 7.85 ₪), per auto.co.il / Ministry of Energy announcement.
insert into public.fuel_prices (valid_from, price_per_liter, source) values
  ('2026-11-01', 7.85, 'gov.il fuel-november-2026'),
  ('2026-12-01', 7.61, 'gov.il fuel-december-2026');
