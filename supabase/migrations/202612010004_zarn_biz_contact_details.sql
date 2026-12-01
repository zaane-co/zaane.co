-- Fuller contact records: more ways to reach people, where they sit in the decision, what they want, who owns them.
alter table public.zarn_biz_contacts
 add column whatsapp text not null default '' check (length(whatsapp)<=40),
 add column preferred_channel text not null default '' check (preferred_channel in ('','email','phone','whatsapp','in_person')),
 add column birthday date,
 add column decision_role text not null default '' check (decision_role in ('','decision_maker','influencer','user','gatekeeper')),
 add column linkedin text not null default '' check (length(linkedin)<=300),
 add column instagram text not null default '' check (length(instagram)<=300),
 add column x_handle text not null default '' check (length(x_handle)<=300),
 add column state text not null default '' check (length(state)<=120),
 add column timezone text not null default '' check (length(timezone)<=60),
 add column interests text[] not null default '{}',
 add column budget text not null default '' check (length(budget)<=60),
 add column priority text not null default '' check (priority in ('','low','medium','high')),
 add column owner_id uuid references public.zarn_members(user_id) on delete set null,
 add column referred_by text not null default '' check (length(referred_by)<=160);
alter table public.zarn_biz_companies add column size text not null default '' check (length(size)<=40);
