-- Meeting rooms inside ZARN, on Cloudflare Realtime (SFU). A scheduled meeting's room uses its run's id.
-- Each person in a room has one SFU session; the tracks they publish are listed so everyone else can pull them.
-- Only the server reads and writes these tables.
create table public.zarn_meet_rooms (
 id uuid primary key default gen_random_uuid(),
 title text not null default 'Meeting' check (length(title) between 1 and 200),
 run_id uuid references public.zarn_meeting_runs(id) on delete set null,
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now(),
 ended_at timestamptz
);
create table public.zarn_meet_peers (
 room_id uuid not null references public.zarn_meet_rooms(id) on delete cascade,
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 session_id text not null,
 tracks jsonb not null default '[]',
 mic boolean not null default true,
 cam boolean not null default true,
 hand boolean not null default false,
 joined_at timestamptz not null default now(),
 seen_at timestamptz not null default now(),
 left_at timestamptz,
 primary key (room_id,user_id)
);
create index zarn_meet_peers_live on public.zarn_meet_peers(room_id) where left_at is null;
alter table public.zarn_meet_rooms enable row level security;
alter table public.zarn_meet_peers enable row level security;
