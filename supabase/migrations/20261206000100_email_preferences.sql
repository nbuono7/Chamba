begin;
create table public.preferencias_correo (
 usuario_id uuid primary key references public.usuarios(id) on delete cascade,
 promociones boolean not null default false,
 actualizado_at timestamptz not null default now()
);
alter table public.preferencias_correo enable row level security;
revoke all on public.preferencias_correo from public,anon,authenticated;
grant select,insert,update on public.preferencias_correo to service_role;
create function public.chamba_campaign_email(p_actor uuid,p_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.promociones;n integer;
begin
 if not exists(select 1 from public.usuarios where id=p_actor and tipo='admin' and estado='aprobado') then raise exception 'No autorizado';end if;
 select * into c from public.promociones where id=p_id for update;
 if c.id is null or c.estado<>'activa' or c.inicio>clock_timestamp() or c.fin<=clock_timestamp() then raise exception 'Campaña no vigente';end if;
 insert into public.notificaciones(usuario_id,clave,titulo,mensaje,enviar_email)
 select d.usuario_id,'promo-email:'||p_id,'Beneficio disponible en ChamBA',c.mensaje||' Código: '||c.codigo||'. Consultá las condiciones y vigencia en Códigos y bonos.',true
 from public.promociones_destinatarios d join public.preferencias_correo pc on pc.usuario_id=d.usuario_id and pc.promociones
 join public.usuarios u on u.id=d.usuario_id and u.email_verificado and u.estado in ('aprobado','pendiente')
 where d.promocion_id=p_id on conflict(usuario_id,clave) do nothing;
 get diagnostics n=row_count;
 insert into public.auditoria(actor_id,accion,datos) values(p_actor,'campana_email',jsonb_build_object('promocion_id',p_id,'encolados',n));
 return jsonb_build_object('encolados',n);
end $$;
revoke all on function public.chamba_campaign_email(uuid,uuid) from public,anon,authenticated;
grant execute on function public.chamba_campaign_email(uuid,uuid) to service_role;
commit;
