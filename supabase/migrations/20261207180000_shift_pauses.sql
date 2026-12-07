-- Pause / resume during a shift.
-- paused_at: when the current pause started (null = not paused).
-- paused_seconds: total paused time already finished; worked time = ended_at - started_at - paused_seconds.
alter table public.shifts
  add column paused_at timestamptz,
  add column paused_seconds integer not null default 0 check (paused_seconds >= 0);
