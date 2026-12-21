-- Clock accountability: plan the day's tasks before clocking in, account for them when clocking out,
-- and a team work time (start, end, grace) so the first clock-in of a day shows early / on time / late.
alter table public.zarn_time_settings
 add column if not exists plan_mode text not null default 'required' check (plan_mode in ('off', 'required')),
 add column if not exists plan_min int not null default 1 check (plan_min between 1 and 20),
 add column if not exists work_start time not null default '09:00',
 add column if not exists work_end time not null default '17:00',
 add column if not exists grace_min int not null default 10 check (grace_min between 0 and 180);

-- plan: the tasks picked at clock-in, [{task_id, title}]. Only the day's first entry carries one.
-- start_diff_min: minutes after the work start time at the day's first clock-in (negative = early). Kept as recorded, even if the work time changes later.
-- end_diff_min: minutes before the work end time at clock-out (positive = left early, negative = stayed late).
alter table public.zarn_time_entries
 add column if not exists plan jsonb,
 add column if not exists start_diff_min int,
 add column if not exists end_diff_min int;
