-- Clock in: each person records when they start and stop working, with breaks. The day is not fixed, so there is no schedule to be late for:
-- an entry is one stretch of work, and a person can have several in a day. Everything is written by the server (so times are the server's
-- clock, never the phone's); people read their own entries directly, and admins and oversight roles read everyone's through the server.
create table public.zarn_time_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 clock_in timestamptz not null default now(),
 clock_out timestamptz,
 break_seconds integer not null default 0 check (break_seconds >= 0),
 break_started_at timestamptz,
 note text not null default '' check (length(note) <= 300),
 -- Where the phone was at the tap, only when an admin has turned location on: {lat, lng, acc} or {status: 'denied' | 'unavailable'}.
 in_loc jsonb check (in_loc is null or length(in_loc::text) <= 300),
 out_loc jsonb check (out_loc is null or length(out_loc::text) <= 300),
 edited_by uuid references public.zarn_members(user_id) on delete set null,
 edited_at timestamptz,
 edit_reason text check (edit_reason is null or length(edit_reason) <= 300),
 created_at timestamptz not null default now(),
 check (clock_out is null or clock_out >= clock_in)
);
-- One open entry per person: you cannot be clocked in twice.
create unique index zarn_time_one_open on public.zarn_time_entries (user_id) where clock_out is null;
create index zarn_time_user_day on public.zarn_time_entries (user_id, clock_in desc);
create index zarn_time_day on public.zarn_time_entries (clock_in desc);
alter table public.zarn_time_entries enable row level security;
create policy read_own on public.zarn_time_entries for select to authenticated using (user_id = (select auth.uid()));

-- One row of settings. location_mode: 'off' (nothing asked or saved) or 'record' (location saved when clocking in or out).
create table public.zarn_time_settings (
 id boolean primary key default true check (id),
 location_mode text not null default 'off' check (location_mode in ('off', 'record')),
 day_hours numeric(4, 2) not null default 8 check (day_hours > 0 and day_hours <= 24),
 updated_by uuid references public.zarn_members(user_id) on delete set null,
 updated_at timestamptz not null default now()
);
insert into public.zarn_time_settings default values;
alter table public.zarn_time_settings enable row level security;
create policy read_team on public.zarn_time_settings for select to authenticated using (private.zarn_is_team_member());
