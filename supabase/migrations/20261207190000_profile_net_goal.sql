-- Profile options: net profit (income minus fuel) and an income goal.
-- Both are opt-in; nothing changes for users who don't set them.

alter table public.profiles
  -- When true, stats/home/export show income minus fuel cost (km / km_per_liter * price).
  add column show_net_profit boolean not null default false,
  -- Income goal in ₪ for one period. null = no goal (no progress bar on home).
  add column goal_amount numeric(8,0) check (goal_amount is null or goal_amount > 0),
  add column goal_period text not null default 'week'
    check (goal_period in ('day', 'week', 'month'));
