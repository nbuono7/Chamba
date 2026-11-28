begin;
alter table public.pedidos add column if not exists fotos_paths text[] not null default '{}';
commit;
