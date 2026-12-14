-- A document can carry a letterhead: the Zaane foot (coloured shapes or a dark bar, with the address) is drawn at the bottom of every page,
-- like a Word footer, instead of sitting inside the text. Null means a plain document.
alter table public.zarn_docs add column letterhead text check (letterhead in ('bold', 'classic'));
