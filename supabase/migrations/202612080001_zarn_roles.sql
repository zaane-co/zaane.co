-- Operational roles (Developer, HR, Operations Manager, CEO ...). Admins manage the list; people hold one or more; tasks can carry one.
-- A role can list task types it owns ("development" -> Developer), so a task of that type gets the role by itself when it is created.
create table public.zarn_roles (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 40),
 color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
 task_types text[] not null default '{}' check (cardinality(task_types) <= 12),
 position int not null default 0,
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now()
);
create unique index zarn_roles_name_key on public.zarn_roles (lower(trim(name)));

create table public.zarn_member_roles (
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 role_id uuid not null references public.zarn_roles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (user_id, role_id)
);
create index zarn_member_roles_role on public.zarn_member_roles (role_id);

alter table public.zarn_roles enable row level security;
alter table public.zarn_member_roles enable row level security;
create policy read_all on public.zarn_roles for select to authenticated using (private.zarn_is_team_member());
create policy read_all on public.zarn_member_roles for select to authenticated using (private.zarn_is_team_member());
-- No write policies: admins change roles through the server.

alter table public.zarn_tasks add column role_id uuid references public.zarn_roles(id) on delete set null;
create index zarn_tasks_role_idx on public.zarn_tasks (role_id) where role_id is not null;

-- A new task with a type that belongs to a role takes that role, unless one was chosen.
create function public.zarn_task_default_role() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.role_id is null and btrim(coalesce(new.type,'')) <> '' then
  select r.id into new.role_id from public.zarn_roles r where lower(btrim(new.type)) = any (r.task_types) order by r.position, r.created_at limit 1;
 end if;
 return new;
end $$;
create trigger zarn_tasks_default_role before insert on public.zarn_tasks for each row execute function public.zarn_task_default_role();

insert into public.zarn_roles (name, color, task_types, position) values
 ('Developer', '#2563eb', '{development}', 0),
 ('Designer', '#7c3aed', '{design}', 1),
 ('Marketing', '#ea580c', '{marketing,content}', 2),
 ('HR', '#db2777', '{}', 3),
 ('Operations Manager', '#0891b2', '{admin}', 4),
 ('CEO', '#c40a3a', '{}', 5);

alter publication supabase_realtime add table public.zarn_roles;
alter publication supabase_realtime add table public.zarn_member_roles;
