-- "Starting soon" pushes: the database calls /api/zarn/meetings/remind every minute (pg_cron + pg_net).
-- The cron job itself carries a secret, so it is created by hand and not kept in this file:
--   select cron.schedule('zarn-meeting-reminders','* * * * *',$$select net.http_post(url:='https://zaane.co/api/zarn/meetings/remind',
--     headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret','<MEETINGS_CRON_SECRET>'),body:='{}'::jsonb)$$);
alter table public.zarn_meeting_runs add column if not exists reminded_at timestamptz;
create extension if not exists pg_net;
create extension if not exists pg_cron;
