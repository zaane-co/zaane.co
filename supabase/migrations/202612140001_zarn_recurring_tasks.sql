-- Repeating tasks. A task can be set to repeat (daily, weekdays, weekly, every 2 weeks, monthly) with an optional end date.
-- When a repeating task is marked done, the next one is created for the next date that is not in the past: same project or client,
-- title, description, type, priority and people, back at To-do, with its dates moved forward and the same repeat setting.
-- Nothing is created on a timer, so a task nobody finishes does not produce a next one (see docs/zarn-recurring-tasks.md).
alter table public.zarn_tasks
 add column repeat text not null default 'none' check (repeat in ('none','daily','weekdays','weekly','biweekly','monthly')),
 add column repeat_until date,
 add column repeat_spawned boolean not null default false;

create function public.zarn_task_repeat() returns trigger language plpgsql security definer set search_path = '' as $$
declare
 base date := coalesce(new.due_at, current_date);
 nxt date := coalesce(new.due_at, current_date);
 new_id uuid := gen_random_uuid();
 guard int := 0;
begin
 -- Only once per task: reopening it and finishing it again does not make a second copy.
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

 insert into public.zarn_tasks (id, project_id, lead_id, title, description, type, priority, status, start_at, due_at, created_by, role_id, repeat, repeat_until, position)
 values (new_id, new.project_id, new.lead_id, new.title, new.description, new.type, new.priority, 'todo',
  case when new.start_at is null or new.due_at is null then null else new.start_at + (nxt - base) end,
  nxt, new.created_by, new.role_id, new.repeat, new.repeat_until, extract(epoch from now()));

 insert into public.zarn_task_assignees (task_id, user_id, project_id)
 select new_id, a.user_id, a.project_id
 from public.zarn_task_assignees a
 join public.zarn_members m on m.user_id = a.user_id and m.deactivated_at is null
 where a.task_id = new.id
 on conflict do nothing;
 return new;
end $$;

create trigger zarn_tasks_repeat before update of status on public.zarn_tasks
 for each row when (new.status = 'done' and old.status is distinct from 'done' and new.repeat <> 'none' and not new.repeat_spawned)
 execute function public.zarn_task_repeat();
