-- Who was invited to a meeting room, so the room can show them (an avatar stack) to everyone who opens it.
create table public.zarn_meet_invites (
  room_id uuid not null,
  user_id uuid not null references public.zarn_members(user_id) on delete cascade,
  invited_by uuid,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.zarn_meet_invites enable row level security; -- read and written by the server only
