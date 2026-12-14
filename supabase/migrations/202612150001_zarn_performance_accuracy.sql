-- Performance accuracy.
-- 1. completed_at: the moment a task was moved to Done. Performance used updated_at, which changes on every later edit, so editing a finished
--    task moved it in or out of a period and could turn "on time" into "late".
-- 2. zarn_task_assignees.auto: marks people added by an "add to every task" role (HR, Operations). They are there to oversee, so their
--    own Performance numbers and the team totals leave them out. Existing rows are marked by a best guess (see the update below).
-- 3. repeat_of: a repeating task's copy points at the task it was copied from, so copies are not counted as "created" by the original creator.
alter table public.zarn_tasks
 add column completed_at timestamptz,
 add column repeat_of uuid references public.zarn_tasks(id) on delete set null;
update public.zarn_tasks set completed_at = updated_at where status = 'done' and completed_at is null;

create function public.zarn_task_completed() returns trigger language plpgsql as $$
begin
 if new.status <> 'done' then new.completed_at := null;
 elsif tg_op = 'INSERT' then new.completed_at := coalesce(new.completed_at, now());
 elsif old.status is distinct from 'done' then new.completed_at := now();
 end if;
 return new;
end $$;
create trigger zarn_tasks_completed before insert or update of status on public.zarn_tasks
 for each row execute function public.zarn_task_completed();

alter table public.zarn_task_assignees add column auto boolean not null default false;
-- Best guess for tasks that already exist: someone holding an "add to every task" role who did not create the task, on a task made
-- since the feature went live (9 December 2026). A person who was added by hand in that window may be marked by mistake.
update public.zarn_task_assignees a set auto = true
from public.zarn_tasks t
where t.id = a.task_id and t.created_at >= '2026-12-09' and t.created_by is distinct from a.user_id
 and exists (select 1 from public.zarn_member_roles mr join public.zarn_roles r on r.id = mr.role_id where mr.user_id = a.user_id and r.auto_assign);

create or replace function public.zarn_task_auto_assign() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.project_id is null then return new; end if;
 insert into public.zarn_task_assignees (task_id, user_id, project_id, auto)
 select distinct new.id, mr.user_id, new.project_id, true
 from public.zarn_roles r
 join public.zarn_member_roles mr on mr.role_id = r.id
 join public.zarn_project_members pm on pm.project_id = new.project_id and pm.user_id = mr.user_id
 join public.zarn_members m on m.user_id = mr.user_id and m.deactivated_at is null
 where r.auto_assign and mr.user_id is distinct from new.created_by
 on conflict do nothing;
 return new;
end $$;

-- The repeating-task copy: remember where it came from and keep the "auto" mark on people who were only added to oversee.
create or replace function public.zarn_task_repeat() returns trigger language plpgsql security definer set search_path = '' as $$
declare
 base date := coalesce(new.due_at, current_date);
 nxt date := coalesce(new.due_at, current_date);
 new_id uuid := gen_random_uuid();
 guard int := 0;
begin
 new.repeat_spawned := true;
 loop
  nxt := case new.repeat
   when 'daily' then nxt + 1
   when 'weekdays' then nxt + case extract(isodow from nxt)::int when 5 then 3 when 6 then 2 else 1 end
   when 'weekly' then nxt + 7
   when 'biweekly' then nxt + 14
   else (nxt + interval '1 month')::date
  end;
  guard := guard + 1;
  exit when nxt >= current_date or guard > 400;
 end loop;
 if new.repeat_until is not null and nxt > new.repeat_until then return new; end if;

 insert into public.zarn_tasks (id, project_id, lead_id, title, description, type, priority, status, start_at, due_at, created_by, role_id, repeat, repeat_until, position, repeat_of)
 values (new_id, new.project_id, new.lead_id, new.title, new.description, new.type, new.priority, 'todo',
  case when new.start_at is null or new.due_at is null then null else new.start_at + (nxt - base) end,
  nxt, new.created_by, new.role_id, new.repeat, new.repeat_until, extract(epoch from now()), new.id);

 insert into public.zarn_task_assignees (task_id, user_id, project_id, auto)
 select new_id, a.user_id, a.project_id, a.auto
 from public.zarn_task_assignees a
 join public.zarn_members m on m.user_id = a.user_id and m.deactivated_at is null
 where a.task_id = new.id
 on conflict do nothing;
 return new;
end $$;
