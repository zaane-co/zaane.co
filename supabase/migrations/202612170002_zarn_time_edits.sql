-- Every correction to a clock entry is kept: what it said before, what it says now, who changed it and why.
create table public.zarn_time_edits (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.zarn_time_entries(id) on delete cascade,
  user_id uuid not null,
  edited_by uuid not null,
  edited_at timestamptz not null default now(),
  old_in timestamptz not null,
  old_out timestamptz,
  new_in timestamptz not null,
  new_out timestamptz,
  reason text not null check (char_length(reason) <= 300)
);
create index zarn_time_edits_entry on public.zarn_time_edits (entry_id, edited_at desc);
alter table public.zarn_time_edits enable row level security;
create policy read_own on public.zarn_time_edits for select to authenticated using (user_id = (select auth.uid()));
