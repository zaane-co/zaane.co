-- Business: what we do for each customer and on what terms, plus a timeline of everything that happens with a contact.
-- Built to hold years of history. Only the server reads these tables (admins only, through /api/zarn/biz).

-- Services we sell, managed by admins and picked on each deal.
create table public.zarn_biz_services (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 80),
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now()
);
create unique index zarn_biz_services_name on public.zarn_biz_services(lower(trim(name)));
insert into public.zarn_biz_services(name) values ('Website'),('Branding'),('App development'),('Social media management'),('SEO'),('Content'),('Consulting'),('Hosting & maintenance')
 on conflict do nothing;

-- Contract details live on the deal: a deal is one piece of work for a contact or company.
alter table public.zarn_biz_deals
 add column services text[] not null default '{}',
 add column scope text not null default '' check (length(scope)<=5000),
 add column contract_type text not null default '' check (contract_type in ('','retainer','project','consulting','licence','other')),
 add column billing text not null default 'one_time' check (billing in ('one_time','monthly','quarterly','yearly')),
 add column start_on date,
 add column end_on date,
 add column ongoing boolean not null default false,
 add column renew_on date,
 add column contract_status text not null default '' check (contract_status in ('','active','paused','ended')),
 add constraint zarn_biz_deals_dates check (start_on is null or end_on is null or start_on<=end_on);
create index zarn_biz_deals_contact on public.zarn_biz_deals(contact_id);
create index zarn_biz_deals_company on public.zarn_biz_deals(company_id);
create index zarn_biz_deals_renew on public.zarn_biz_deals(renew_on) where renew_on is not null;

-- Timeline: notes, calls, meetings and emails with a contact. A follow-up date also puts a reminder in To-dos.
create table public.zarn_biz_activities (
 id uuid primary key default gen_random_uuid(),
 contact_id uuid not null references public.zarn_biz_contacts(id) on delete cascade,
 deal_id uuid references public.zarn_biz_deals(id) on delete set null,
 kind text not null default 'note' check (kind in ('note','call','meeting','email')),
 body text not null check (length(trim(body)) between 1 and 10000),
 happened_at timestamptz not null default now(),
 follow_up_on date,
 todo_id uuid references public.zarn_todos(id) on delete set null,
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now()
);
create index zarn_biz_activities_contact on public.zarn_biz_activities(contact_id,happened_at desc);

alter table public.zarn_biz_services enable row level security;
alter table public.zarn_biz_activities enable row level security;
revoke all on public.zarn_biz_services, public.zarn_biz_activities from anon, authenticated;
create policy server_only on public.zarn_biz_services as restrictive for all to anon, authenticated using (false) with check (false);
create policy server_only on public.zarn_biz_activities as restrictive for all to anon, authenticated using (false) with check (false);
