-- A shift now covers several apps (per-app rows in shift_apps), so shifts.app_id is optional.
-- Without this, starting a shift failed with a NOT NULL error (400 from PostgREST).
alter table public.shifts alter column app_id drop not null;
