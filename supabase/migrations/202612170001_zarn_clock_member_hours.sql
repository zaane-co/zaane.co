-- A different "hours in a day" for one person (for example a part-time staff member).
-- Only drives the "of Nh" progress bar. People without a row use the default in zarn_time_settings.
create table public.zarn_time_member_hours (
  user_id uuid primary key references public.zarn_members(user_id) on delete cascade,
  day_hours numeric not null check (day_hours >= 1 and day_hours <= 24),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.zarn_time_member_hours enable row level security;
create policy read_own on public.zarn_time_member_hours for select to authenticated using (user_id = (select auth.uid()));
