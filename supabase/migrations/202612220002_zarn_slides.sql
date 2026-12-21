-- Slides: a presentation lives in Drive like docs, sheets and forms, with its slides as JSON in content.
alter table public.zarn_docs drop constraint if exists zarn_docs_kind_check;
alter table public.zarn_docs add constraint zarn_docs_kind_check check(kind in ('doc','sheet','form','slides'));
