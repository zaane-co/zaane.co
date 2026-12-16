-- "Count time only while ZARN is open". The app checks in about once a minute while it is on screen. If it goes quiet for more
-- than a couple of minutes the gap is kept as away time and not counted; the clock carries on when the person is back.
alter table public.zarn_time_settings add column away_mode text not null default 'pause' check (away_mode in ('off','pause'));
alter table public.zarn_time_entries add column last_seen_at timestamptz;
alter table public.zarn_time_entries add column away_seconds integer not null default 0 check (away_seconds >= 0);
