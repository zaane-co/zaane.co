-- A role can be switched to "add to every task": the people who hold it are added as assignees on every new task in a project
-- they are already a member of (the same way the creator is added to their own task). They also get the Team progress page.
-- This changes nothing about who can read tasks, and it does not touch tasks that already exist.
alter table public.zarn_roles add column auto_assign boolean not null default false;
update public.zarn_roles set auto_assign = true where lower(name) in ('hr', 'operations manager');

-- Task roles/types are no longer used to tag tasks: stop the automatic tag from the earlier roles migration.
drop trigger if exists zarn_tasks_default_role on public.zarn_tasks;
drop function if exists public.zarn_task_default_role();

create function public.zarn_task_auto_assign() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.project_id is null then return new; end if;
 insert into public.zarn_task_assignees (task_id, user_id, project_id)
 select distinct new.id, mr.user_id, new.project_id
 from public.zarn_roles r
 join public.zarn_member_roles mr on mr.role_id = r.id
 join public.zarn_project_members pm on pm.project_id = new.project_id and pm.user_id = mr.user_id
 join public.zarn_members m on m.user_id = mr.user_id and m.deactivated_at is null
 where r.auto_assign
 on conflict do nothing;
 return new;
end $$;
create trigger zarn_tasks_auto_assign after insert on public.zarn_tasks for each row execute function public.zarn_task_auto_assign();
