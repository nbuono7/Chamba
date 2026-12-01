begin;
create table public.usuario_sesiones (
 id uuid primary key,
 usuario_id uuid not null references public.usuarios(id),
 created_at timestamptz not null default clock_timestamp(),
 revocada_at timestamptz
);
create index usuario_sesiones_usuario_idx on public.usuario_sesiones(usuario_id);
alter table public.usuario_sesiones enable row level security;
revoke all on public.usuario_sesiones from public,anon,authenticated;
grant select,insert,update on public.usuario_sesiones to service_role;
commit;
