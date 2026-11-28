begin;
-- Editable display image is separate from identity verification evidence.
alter table public.usuarios add column if not exists avatar_path text;
commit;
