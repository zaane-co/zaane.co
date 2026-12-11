-- ZARN Finance, Manaa-style: every naira sits in a book (a bank account, cash, a wallet), categories are yours to edit,
-- entries and invoice payments can carry tax, money can move between books, and bank statements import without doubling up.
-- Admin-only like the rest of Business: the app reads these with the service role, so anon and signed-in roles get nothing.

create table public.zarn_fin_books (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 80),
 kind text not null default 'bank' check (kind in ('bank','cash','wallet','card','pos','other')),
 bank text not null default '' check (length(bank)<=80),
 account_number text not null default '' check (length(account_number)<=40),
 currency text not null default 'NGN' check (length(currency) between 3 and 4),
 -- What was in the book before the first entry recorded here.
 opening_balance numeric(14,2) not null default 0,
 color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
 note text not null default '' check (length(note)<=1000),
 position int not null default 0,
 archived_at timestamptz,
 created_by uuid references public.zarn_members(user_id) on delete set null,
 created_at timestamptz not null default now()
);

create table public.zarn_fin_categories (
 id uuid primary key default gen_random_uuid(),
 direction text not null check (direction in ('in','out')),
 name text not null check (length(trim(name)) between 1 and 60),
 created_at timestamptz not null default now()
);
create unique index zarn_fin_categories_name on public.zarn_fin_categories(direction,lower(trim(name)));

-- Start with the categories the app used to hard-code, plus any already typed on entries and bills.
insert into public.zarn_fin_categories(direction,name)
select d,n from (values
 ('in','Customer payment'),('in','Retainer'),('in','Product sales'),('in','Refund'),('in','Other income'),
 ('out','Salaries'),('out','Contractors'),('out','Software'),('out','Rent & utilities'),('out','Internet & phone'),('out','Marketing'),
 ('out','Equipment'),('out','Transport'),('out','Taxes & fees'),('out','Bank charges'),('out','Other')) v(d,n)
on conflict do nothing;
insert into public.zarn_fin_categories(direction,name)
select distinct direction,trim(category) from public.zarn_biz_entries where trim(category)<>''
on conflict do nothing;
insert into public.zarn_fin_categories(direction,name)
select distinct 'out',trim(category) from public.zarn_bills where trim(category)<>''
on conflict do nothing;

alter table public.zarn_biz_entries
 add column book_id uuid references public.zarn_fin_books(id) on delete restrict,
 -- VAT (or other tax) included in the amount, for the tax report.
 add column tax_amount numeric(14,2) not null default 0 check (tax_amount>=0),
 -- A move between two books is a pair of entries (out of one, into the other) sharing this id; reports leave them out.
 add column transfer_id uuid,
 -- Set on rows that came from a bank statement, so importing the same statement twice adds nothing.
 add column import_ref text check (import_ref is null or length(import_ref)<=200);
create index zarn_biz_entries_book on public.zarn_biz_entries(book_id,paid_on desc);
create unique index zarn_biz_entries_import on public.zarn_biz_entries(book_id,import_ref) where import_ref is not null;
create index zarn_biz_entries_transfer on public.zarn_biz_entries(transfer_id) where transfer_id is not null;
create index if not exists zarn_biz_entries_bill_id on public.zarn_biz_entries(bill_id) where bill_id is not null;

alter table public.zarn_biz_payments
 add column book_id uuid references public.zarn_fin_books(id) on delete restrict,
 -- Withholding tax the client deducted before paying; the amount is what actually landed.
 add column wht_amount numeric(14,2) not null default 0 check (wht_amount>=0);
create index zarn_biz_payments_book on public.zarn_biz_payments(book_id,paid_on desc);

-- One "Main account" book per currency already in use, holding everything recorded so far, so nothing goes missing.
do $$
declare c text; b uuid;
begin
 for c in
  select distinct currency from (
   select currency from public.zarn_biz_entries union select currency from public.zarn_biz_invoices union select 'NGN'
  ) x order by 1
 loop
  insert into public.zarn_fin_books(name,currency,position)
  values (case when c='NGN' then 'Main account' else 'Main account ('||c||')' end,c,case when c='NGN' then 0 else 1 end)
  returning id into b;
  update public.zarn_biz_entries set book_id=b where currency=c and book_id is null;
  update public.zarn_biz_payments p set book_id=b from public.zarn_biz_invoices i where i.id=p.invoice_id and i.currency=c and p.book_id is null;
 end loop;
end $$;

-- What has gone in and out of each book, entries and invoice payments together.
create view public.zarn_fin_book_totals with (security_invoker=true) as
 select book_id,
  sum(case when direction='in' then amount else 0 end)::numeric(16,2) as money_in,
  sum(case when direction='out' then amount else 0 end)::numeric(16,2) as money_out,
  count(*)::int as entries,
  max(paid_on) as last_on
 from (
  select book_id,direction,amount,paid_on from public.zarn_biz_entries where book_id is not null
  union all
  select book_id,'in',amount,paid_on from public.zarn_biz_payments where book_id is not null
 ) t
 group by book_id;

alter table public.zarn_fin_books enable row level security;
alter table public.zarn_fin_categories enable row level security;
revoke all on public.zarn_fin_books from anon, authenticated;
revoke all on public.zarn_fin_categories from anon, authenticated;
revoke all on public.zarn_fin_book_totals from anon, authenticated;
