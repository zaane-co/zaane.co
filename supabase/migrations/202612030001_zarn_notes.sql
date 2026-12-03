-- Notes: quick personal or shared notes. A note can stand alone, or be attached to ONE project, client or task, and moved or detached later.
-- Who sees a note is chosen by its author each time:
--   private  = only the author
--   team     = every team member (not guests)
--   attached = whoever can see the thing it is attached to (project members, the client's team, or people on the task)
create table public.zarn_notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 body text not null check (length(trim(body)) between 1 and 8000),
 visibility text not null default 'private' check (visibility in ('private','team','attached')),
 pinned boolean not null default false,
 project_id uuid references public.zarn_projects(id) on delete set null,
 lead_id uuid references public.leads(id) on delete set null,
 task_id uuid references public.zarn_tasks(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint zarn_notes_one_attachment check (num_nonnulls(project_id,lead_id,task_id)<=1)
);
create index zarn_notes_owner on public.zarn_notes(user_id,created_at desc);
create index zarn_notes_project on public.zarn_notes(project_id) where project_id is not null;
create index zarn_notes_lead on public.zarn_notes(lead_id) where lead_id is not null;
create index zarn_notes_task on public.zarn_notes(task_id) where task_id is not null;

-- A note shared with "whoever can see what it is attached to" has nobody to share with once it is detached, or once the project,
-- client or task is deleted. It falls back to private instead of widening or leaking. Also keeps updated_at current.
create function private.zarn_notes_tidy() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.visibility='attached' and num_nonnulls(new.project_id,new.lead_id,new.task_id)=0 then new.visibility:='private'; end if;
 if tg_op='UPDATE' then new.updated_at:=now(); end if;
 return new;
end $$;
create trigger zarn_notes_tidy before insert or update on public.zarn_notes for each row execute function private.zarn_notes_tidy();

alter table public.zarn_notes enable row level security;

-- Read: your own notes, notes shared with the whole team, and notes shared with the members of something you can see.
create policy note_read on public.zarn_notes for select to authenticated using(private.zarn_is_team_member() and (
 user_id=(select auth.uid())
 or visibility='team'
 or (visibility='attached' and (
   (project_id is not null and private.zarn_in_project(project_id))
   or (lead_id is not null and private.zarn_in_client(lead_id))
   or (task_id is not null and private.zarn_can_see_task(task_id))))));

-- Write: only you, and only onto things you can already see, so a note can't be pushed into a project or client you aren't in.
create policy note_add on public.zarn_notes for insert to authenticated with check(
 user_id=(select auth.uid()) and private.zarn_is_team_member()
 and (project_id is null or private.zarn_in_project(project_id))
 and (lead_id is null or private.zarn_in_client(lead_id))
 and (task_id is null or private.zarn_can_see_task(task_id)));
create policy note_edit on public.zarn_notes for update to authenticated
 using(user_id=(select auth.uid()) and private.zarn_is_team_member())
 with check(user_id=(select auth.uid()) and private.zarn_is_team_member()
  and (project_id is null or private.zarn_in_project(project_id))
  and (lead_id is null or private.zarn_in_client(lead_id))
  and (task_id is null or private.zarn_can_see_task(task_id)));
create policy note_remove on public.zarn_notes for delete to authenticated using(user_id=(select auth.uid()) and private.zarn_is_team_member());
