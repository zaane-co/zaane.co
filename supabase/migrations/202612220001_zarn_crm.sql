-- Business CRM: your own pipeline stages with follow-up rules, outreach templates (WhatsApp, email), meeting links,
-- proposals with a public accept page, and automatic invoices for recurring customers.
-- Every table here is read and written only by the server (admin-only Business API), so RLS is on with no policies.

-- 1. Pipeline stages. `key` is what a deal's `stage` holds; the built-in keys keep working.
create table if not exists public.zarn_biz_stages (
 key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
 label text not null check (length(trim(label)) between 1 and 40),
 color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
 position int not null default 0,
 kind text not null default 'open' check (kind in ('open', 'won', 'lost')),
 -- remind the deal owner when a deal sits in this stage this many days with no activity (null = never)
 stale_days int check (stale_days is null or stale_days between 1 and 365),
 created_at timestamptz not null default now()
);
alter table public.zarn_biz_stages enable row level security;
insert into public.zarn_biz_stages (key, label, color, position, kind, stale_days) values
 ('new', 'Lead', '#2563eb', 0, 'open', null),
 ('contacted', 'Contacted', '#0891b2', 1, 'open', 7),
 ('texted', 'Texted', '#0d9488', 2, 'open', 7),
 ('follow_up', 'Follow-up', '#ca8a04', 3, 'open', 3),
 ('meeting', 'Meeting booked', '#4f46e5', 4, 'open', null),
 ('proposal', 'Proposal sent', '#7c3aed', 5, 'open', 5),
 ('negotiation', 'Negotiation', '#d97706', 6, 'open', 7),
 ('won', 'Won', '#16a34a', 7, 'won', null),
 ('lost', 'Lost', '#dc2626', 8, 'lost', null)
on conflict (key) do nothing;

-- Deals may now sit in any stage from the table above.
alter table public.zarn_biz_deals drop constraint if exists zarn_biz_deals_stage_check;
alter table public.zarn_biz_deals
 add column if not exists owner_id uuid references public.zarn_members(user_id) on delete set null,
 add column if not exists follow_up_on date,
 add column if not exists stage_changed_at timestamptz not null default now(),
 add column if not exists last_activity_at timestamptz,
 add column if not exists stale_alerted_on date,
 add column if not exists follow_up_alerted_on date,
 -- recurring customers: the next invoice is drafted automatically on this date
 add column if not exists auto_invoice boolean not null default false,
 add column if not exists next_invoice_on date,
 add column if not exists renew_alerted_on date;

-- 2. Timeline: more kinds of touch.
alter table public.zarn_biz_activities drop constraint if exists zarn_biz_activities_kind_check;
alter table public.zarn_biz_activities add constraint zarn_biz_activities_kind_check
 check (kind in ('note', 'call', 'meeting', 'email', 'whatsapp', 'text', 'stage', 'proposal', 'invoice'));

-- 3. Message templates. Placeholders: {first_name} {name} {company} {my_name} {meeting_link} {deal}
create table if not exists public.zarn_biz_templates (
 id uuid primary key default gen_random_uuid(),
 channel text not null check (channel in ('whatsapp', 'email')),
 name text not null check (length(trim(name)) between 1 and 80),
 subject text not null default '' check (length(subject) <= 200),
 body text not null check (length(trim(body)) between 1 and 10000),
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now()
);
alter table public.zarn_biz_templates enable row level security;
insert into public.zarn_biz_templates (channel, name, body) values
 ('whatsapp', 'First hello', 'Hi {first_name}, this is {my_name}. Thanks for your interest. When is a good time for a quick chat?'),
 ('whatsapp', 'Follow up', 'Hi {first_name}, just following up on our last conversation. Any thoughts?'),
 ('whatsapp', 'Meeting link', 'Hi {first_name}, here is the link to book a time with me: {meeting_link}');
insert into public.zarn_biz_templates (channel, name, subject, body) values
 ('email', 'Follow up', 'Following up', 'Hi {first_name},

Just following up on our last conversation. Is there anything else you need from us?

Best,
{my_name}'),
 ('email', 'Book a meeting', 'Let''s find a time', 'Hi {first_name},

You can pick a time that suits you here: {meeting_link}

Best,
{my_name}');

-- Each person's booking or meeting link, used by {meeting_link}.
alter table public.zarn_members add column if not exists booking_link text not null default '' check (length(booking_link) <= 500);

-- 4. Proposals: written in the app, opened by the client on a private link, accepted (typed signature) or declined.
create table if not exists public.zarn_biz_proposals (
 id uuid primary key default gen_random_uuid(),
 deal_id uuid references public.zarn_biz_deals(id) on delete set null,
 contact_id uuid references public.zarn_biz_contacts(id) on delete set null,
 title text not null check (length(trim(title)) between 1 and 200),
 content text not null default '' check (length(content) <= 400000),
 amount numeric(14, 2) check (amount is null or amount >= 0),
 currency text not null default 'NGN' check (length(currency) between 3 and 4),
 valid_until date,
 status text not null default 'draft' check (status in ('draft', 'sent', 'viewed', 'accepted', 'declined')),
 token text not null unique default (replace(gen_random_uuid()::text, '-', '') || substr(md5(random()::text), 1, 4)),
 sent_at timestamptz,
 first_viewed_at timestamptz,
 last_viewed_at timestamptz,
 views int not null default 0,
 decided_at timestamptz,
 signer_name text not null default '' check (length(signer_name) <= 160),
 signer_ip text not null default '' check (length(signer_ip) <= 64),
 decline_reason text not null default '' check (length(decline_reason) <= 2000),
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists zarn_biz_proposals_deal on public.zarn_biz_proposals(deal_id);
create index if not exists zarn_biz_proposals_contact on public.zarn_biz_proposals(contact_id);
alter table public.zarn_biz_proposals enable row level security;

-- 5. Weekly billing for recurring customers.
alter table public.zarn_biz_deals drop constraint if exists zarn_biz_deals_billing_check;
alter table public.zarn_biz_deals add constraint zarn_biz_deals_billing_check check (billing in ('one_time', 'weekly', 'monthly', 'quarterly', 'yearly'));
