-- Files on notes: documents and images attached to a note. They live in a private storage bucket and are opened through short-lived signed links.
-- Whoever can read a note can open its files, because every read below is checked against the notes table, which has its own rules
-- (private / team / attached). Only the author can add or remove files. Types are limited to documents, spreadsheets, slides, PDFs,
-- text, zip and common images (no SVG, no programs or scripts), up to 25 MB each.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('zarn-note-files','zarn-note-files',false,26214400,array[
 'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
 'application/vnd.oasis.opendocument.text','application/vnd.oasis.opendocument.spreadsheet','application/vnd.oasis.opendocument.presentation',
 'application/rtf','text/plain','text/markdown','text/csv','application/json','application/zip',
 'image/jpeg','image/png','image/gif','image/webp','image/avif','image/heic'])
on conflict (id) do nothing;

create table public.zarn_note_files (
 id uuid primary key default gen_random_uuid(),
 note_id uuid not null references public.zarn_notes(id) on delete cascade,
 user_id uuid not null references public.zarn_members(user_id) on delete cascade,
 path text not null unique,
 name text not null check (length(trim(name)) between 1 and 200),
 mime text not null,
 size_bytes integer not null check (size_bytes between 1 and 26214400),
 created_at timestamptz not null default now()
);
create index zarn_note_files_note on public.zarn_note_files(note_id, created_at);
alter table public.zarn_note_files enable row level security;

-- The subquery on zarn_notes runs under the notes table's own read rules, so a file is only listed for people who can see the note.
create policy note_files_read on public.zarn_note_files for select to authenticated using(
 private.zarn_is_team_member() and exists(select 1 from public.zarn_notes n where n.id=note_id));
create policy note_files_add on public.zarn_note_files for insert to authenticated with check(
 user_id=(select auth.uid()) and private.zarn_is_team_member()
 and exists(select 1 from public.zarn_notes n where n.id=note_id and n.user_id=(select auth.uid())));
create policy note_files_remove on public.zarn_note_files for delete to authenticated using(
 user_id=(select auth.uid()) and private.zarn_is_team_member());

-- Stored under "<author id>/<note id>/<file>". The author can upload and delete their own; anyone can fetch a file that has a row they are
-- allowed to see (or their own file, right after uploading).
create policy note_files_obj_read on storage.objects for select to authenticated using(
 bucket_id='zarn-note-files' and private.zarn_is_team_member() and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or exists(select 1 from public.zarn_note_files f where f.path=name)));
create policy note_files_obj_add on storage.objects for insert to authenticated with check(
 bucket_id='zarn-note-files' and private.zarn_is_team_member() and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy note_files_obj_remove on storage.objects for delete to authenticated using(
 bucket_id='zarn-note-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
