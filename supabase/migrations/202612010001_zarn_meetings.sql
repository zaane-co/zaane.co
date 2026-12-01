-- Meetings: set up once or repeating. Each occurrence gets its own Zoho Meeting link, created under the organiser's
-- Zoho account, and every invited teammate gets it in a DM and by email. Only the server reads and writes these tables.
create table public.zarn_meetings (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) between 1 and 200),
 agenda text not null default '' check (length(agenda)<=4000),
 organizer_id uuid not null references public.zarn_members(user_id) on delete cascade,
 starts_at timestamptz not null,
 duration_min int not null default 30 check (duration_min between 5 and 600),
 repeat text not null default 'none' check (repeat in ('none','daily','weekdays','weekly','biweekly','monthly')),
 repeat_until date,
 cancelled_at timestamptz,
 created_at timestamptz not null default now()
);
create index zarn_meetings_live on public.zarn_meetings(starts_at) where cancelled_at is null;

create table public.zarn_meeting_people (
 meeting_id uuid not null references public.zarn_meetings on delete cascade,
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 primary key (meeting_id,user_id)
);
create index zarn_meeting_people_user on public.zarn_meeting_people(user_id);

create table public.zarn_meeting_runs (
 id uuid primary key default gen_random_uuid(),
 meeting_id uuid not null references public.zarn_meetings on delete cascade,
 starts_at timestamptz not null,
 zoho_key text,
 join_link text,
 start_link text,
 error text,
 notified_at timestamptz,
 cancelled_at timestamptz,
 created_at timestamptz not null default now(),
 unique (meeting_id,starts_at)
);
create index zarn_meeting_runs_time on public.zarn_meeting_runs(starts_at);

-- Zoho Meeting needs the organiser's Zoho org and user ids, learned the first time they schedule.
alter table public.zarn_mail_accounts add column meeting_org text, add column meeting_user text;

alter table public.zarn_meetings enable row level security;
alter table public.zarn_meeting_people enable row level security;
alter table public.zarn_meeting_runs enable row level security;
revoke all on public.zarn_meetings, public.zarn_meeting_people, public.zarn_meeting_runs from anon, authenticated;
