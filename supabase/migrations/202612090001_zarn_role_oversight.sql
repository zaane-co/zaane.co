-- A role can be marked "oversight": people holding it get the Team progress page, a read-only look at how staff are doing
-- on the projects they are already members of. This changes nothing about who can read tasks.
alter table public.zarn_roles add column oversight boolean not null default false;
update public.zarn_roles set oversight = true where lower(name) in ('hr', 'operations manager');
