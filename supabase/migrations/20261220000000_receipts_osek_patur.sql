-- עוסק פטור: receipts the courier issued (to Wolt, תן ביס, ...) and the yearly turnover ceiling.
-- The ceiling counts money received in the calendar year, so the receipts' sum is what matters.

create table public.receipts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  issued_on   date not null,                      -- receipt date: decides the year it counts in
  amount      numeric(10,2) not null check (amount > 0 and amount < 10000000),
  client      text check (char_length(client) <= 120),   -- e.g. "וולט"
  number      text check (char_length(number) <= 40),    -- receipt number as printed
  notes       text check (char_length(notes) <= 500),
  file_path   text,                               -- object in storage bucket "receipts": <user_id>/<file>
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index receipts_user_date on public.receipts (user_id, issued_on desc);

create trigger receipts_set_updated_at before update on public.receipts
for each row execute function public.set_updated_at();

alter table public.receipts enable row level security;
create policy "receipts: own rows select" on public.receipts for select to authenticated using ((select auth.uid()) = user_id);
create policy "receipts: own rows insert" on public.receipts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "receipts: own rows update" on public.receipts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "receipts: own rows delete" on public.receipts for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.receipts to authenticated;

-- Own ceiling in ₪. null = the official ceiling of that year (kept in the app: 2025 120,000, 2026 122,833).
alter table public.profiles
  add column patur_ceiling numeric(9,0) check (patur_ceiling is null or patur_ceiling > 0);

-- Private bucket for the receipt files (photo or PDF). Each user reads and writes only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

create policy "receipts files: own folder select" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts files: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipts files: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
