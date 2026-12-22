-- People the host has specifically allowed to add others to a meeting (on top of the "let everyone add people" switch).
alter table public.zarn_meet_rooms add column if not exists inviters uuid[] not null default '{}';
