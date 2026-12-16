-- Day wrap-up at clock-out, and review of each finished entry by the roles an admin picks.
create table public.zarn_time_approver_roles (
  role_id uuid primary key references public.zarn_roles(id) on delete cascade
);
alter table public.zarn_time_approver_roles enable row level security; -- read and written by the server only

alter table public.zarn_time_entries
  add column wrapup jsonb,
  add column wrapup_skipped boolean not null default false,
  add column review_status text check (review_status in ('approved','queried')),
  add column review_note text check (char_length(review_note) <= 300),
  add column reviewed_by uuid,
  add column reviewed_at timestamptz;
