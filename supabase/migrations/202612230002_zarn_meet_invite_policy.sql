-- Who may add people to a meeting. Off by default: only the person who made the meeting (or the organiser of a scheduled one)
-- can invite, until they switch on "Let others add people".
alter table public.zarn_meet_rooms add column if not exists members_can_invite boolean not null default false;
