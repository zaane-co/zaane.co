-- Security advisor tidy-up.
-- 1) These functions are called by the app for signed-in people only; nobody signed out should be able to call them.
--    They stay SECURITY DEFINER because each checks the caller itself (auth.uid()) before doing anything.
do $$ declare f text; begin
 foreach f in array array['public.zarn_folder_role(uuid)','public.zarn_doc_role(uuid)','public.zarn_mark_read(uuid)','public.zarn_mark_delivered(uuid)','public.zarn_open_dm(uuid[])'] loop
  execute format('revoke execute on function %s from public, anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
do $$ declare r record; begin
 for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('zarn_doc_compact','zarn_doc_seed') loop
  execute format('revoke execute on function %s from public, anon',r.sig);
  execute format('grant execute on function %s to authenticated',r.sig);
 end loop;
end $$;
-- 2) Tables only the server reads (with the service key). An explicit "no access" policy makes that intent clear.
do $$ declare t text; begin
 foreach t in array array['zarn_bills','zarn_biz_companies','zarn_biz_contacts','zarn_biz_deals','zarn_biz_entries','zarn_biz_invoices','zarn_biz_payments','zarn_mail_accounts','zarn_meetings','zarn_meeting_people','zarn_meeting_runs'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop policy if exists server_only on public.%I',t);
   execute format('create policy server_only on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',t);
  end if;
 end loop;
end $$;
