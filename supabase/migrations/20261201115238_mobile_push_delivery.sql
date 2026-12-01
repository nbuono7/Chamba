begin;
create table public.push_dispositivos (
 id uuid primary key default gen_random_uuid(), usuario_id uuid not null references public.usuarios(id),
 sesion_id uuid not null references public.usuario_sesiones(id), session_version integer not null,
 token text not null unique check(length(token) between 20 and 250), plataforma text not null check(plataforma in ('ios','android')),
 activo boolean not null default true, registrado_at timestamptz not null default clock_timestamp()
);
create index push_dispositivos_usuario_idx on public.push_dispositivos(usuario_id);
create index push_dispositivos_sesion_idx on public.push_dispositivos(sesion_id);
create table public.push_entregas (
 id uuid primary key default gen_random_uuid(), notificacion_id uuid not null references public.notificaciones(id),
 dispositivo_id uuid not null references public.push_dispositivos(id), sesion_id uuid not null references public.usuario_sesiones(id),
 estado text not null default 'pendiente' check(estado in ('pendiente','recibo','entregado','fallido','cancelado')),
 ticket text, intentos integer not null default 0, siguiente_at timestamptz not null default clock_timestamp(),
 lease uuid, lease_hasta timestamptz, ultimo_error text, unique(notificacion_id,dispositivo_id)
);
create index push_entregas_pendientes_idx on public.push_entregas(siguiente_at) where estado in ('pendiente','recibo');
create index push_entregas_dispositivo_idx on public.push_entregas(dispositivo_id);
create index push_entregas_sesion_idx on public.push_entregas(sesion_id);
alter table public.push_dispositivos enable row level security;
alter table public.push_entregas enable row level security;
revoke all on public.push_dispositivos,public.push_entregas from public,anon,authenticated;
grant select,insert,update on public.push_dispositivos,public.push_entregas to service_role;
create function public.chamba_push_register(p_actor uuid,p_session uuid,p_token text,p_platform text,p_active boolean) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.usuarios;
begin
 select * into u from public.usuarios where id=p_actor;
 if u.id is null or u.tipo not in ('cliente','socio') or not u.email_verificado or u.estado not in ('aprobado','pendiente') or not exists(select 1 from public.usuario_sesiones where id=p_session and usuario_id=p_actor and revocada_at is null) then raise exception 'Sesión no disponible para notificaciones.';end if;
 if p_token !~ '^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]+\]$' or length(p_token)>250 or p_platform not in ('ios','android') then raise exception 'Dispositivo inválido.';end if;
 if not p_active then
 update public.push_dispositivos set activo=false where token=p_token and usuario_id=p_actor and sesion_id=p_session;
 else
 insert into public.push_dispositivos(usuario_id,sesion_id,session_version,token,plataforma) values(p_actor,p_session,u.session_version,p_token,p_platform)
 on conflict(token) do update set usuario_id=excluded.usuario_id,sesion_id=excluded.sesion_id,session_version=excluded.session_version,plataforma=excluded.plataforma,activo=true,
 registrado_at=case when push_dispositivos.sesion_id=excluded.sesion_id and push_dispositivos.activo then push_dispositivos.registrado_at else clock_timestamp() end;
 end if;
 return jsonb_build_object('ok',true);
end $$;
create function public.chamba_push_claim() returns table(id uuid,notificacion_id uuid,usuario_id uuid,token text,estado text,ticket text,lease uuid,intentos integer) language plpgsql security invoker set search_path='' as $$
begin
 insert into public.push_entregas(notificacion_id,dispositivo_id,sesion_id)
 select n.id,d.id,d.sesion_id from public.notificaciones n join public.push_dispositivos d on d.usuario_id=n.usuario_id
 join public.usuario_sesiones s on s.id=d.sesion_id join public.usuarios u on u.id=d.usuario_id
 where d.activo and s.revocada_at is null and u.session_version=d.session_version and n.created_at>=d.registrado_at and n.created_at>clock_timestamp()-interval '1 day' and n.leida_at is null
 on conflict do nothing;
 update public.push_entregas e set estado='cancelado',lease=null,lease_hasta=null where e.estado in ('pendiente','recibo') and not exists(
 select 1 from public.push_dispositivos d join public.usuario_sesiones s on s.id=d.sesion_id join public.usuarios u on u.id=d.usuario_id
 where d.id=e.dispositivo_id and d.sesion_id=e.sesion_id and d.activo and s.revocada_at is null and d.session_version=u.session_version and u.estado in ('aprobado','pendiente'));
 return query with chosen as (
 select e.id from public.push_entregas e where e.estado in ('pendiente','recibo') and e.siguiente_at<=clock_timestamp() and (e.lease_hasta is null or e.lease_hasta<clock_timestamp()) order by e.siguiente_at limit 20 for update skip locked
 ), claimed as (
 update public.push_entregas e set lease=gen_random_uuid(),lease_hasta=clock_timestamp()+interval '5 minutes',intentos=e.intentos+1 from chosen c where e.id=c.id returning e.*
 ) select e.id,e.notificacion_id,d.usuario_id,d.token,e.estado,e.ticket,e.lease,e.intentos from claimed e join public.push_dispositivos d on d.id=e.dispositivo_id;
end $$;
create function public.chamba_push_ack(p_id uuid,p_lease uuid,p_state text,p_ticket text default null,p_error text default null,p_disable boolean default false) returns void language plpgsql security invoker set search_path='' as $$
declare e public.push_entregas;
begin
 select * into e from public.push_entregas where id=p_id and lease=p_lease for update;
 if e.id is null then return;end if;
 if p_state not in ('pendiente','recibo','entregado','fallido') then raise exception 'Estado inválido.';end if;
 if p_disable then update public.push_dispositivos set activo=false where id=e.dispositivo_id and sesion_id=e.sesion_id;end if;
 update public.push_entregas set estado=case when e.intentos>=8 and p_state in ('pendiente','recibo') then 'fallido' else p_state end,
 ticket=coalesce(p_ticket,e.ticket),ultimo_error=left(p_error,200),lease=null,lease_hasta=null,
 siguiente_at=clock_timestamp()+case when p_state='recibo' then interval '15 minutes' else make_interval(secs=>least(3600,60*power(2,least(e.intentos,6))::integer)) end where push_entregas.id=e.id;
end $$;
revoke all on function public.chamba_push_register(uuid,uuid,text,text,boolean),public.chamba_push_claim(),public.chamba_push_ack(uuid,uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.chamba_push_register(uuid,uuid,text,text,boolean),public.chamba_push_claim(),public.chamba_push_ack(uuid,uuid,text,text,text,boolean) to service_role;

-- Chat/offer notices appear in the inbox and push, without an email per message.
alter table public.notificaciones add column enviar_email boolean not null default true;
create or replace function public.chamba_outbox_claim() returns setof public.notificaciones language plpgsql security invoker set search_path='' as $$
begin
 return query update public.notificaciones n set lease=gen_random_uuid(),lease_hasta=clock_timestamp()+interval '5 minutes',intentos=intentos+1
 where n.id in (select id from public.notificaciones where enviar_email and enviado_at is null and proximo_intento<=clock_timestamp() and (lease_hasta is null or lease_hasta<clock_timestamp()) order by created_at limit 5 for update skip locked) returning n.*;
end $$;
create function public.chamba_activity_notice() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.pedidos; recipient uuid; title text; notice_key text;
begin
 select * into p from public.pedidos where id=new.pedido_id;
 if p.id is null then return new;end if;
 if tg_table_name='mensajes' then
  if new.autor_id=p.usuario_id then recipient:=p.profesional_id;
  elsif new.autor_id=p.profesional_id then recipient:=p.usuario_id;
  else return new;end if;
  title:='Nuevo mensaje';notice_key:='mensaje:'||new.id;
 else
  if new.estado not in ('pendiente','negociando') then return new;end if;
  if tg_op='UPDATE' then
   if new.precio_ofertado is not distinct from old.precio_ofertado and new.ultima_oferta_de is not distinct from old.ultima_oferta_de then return new;end if;
   title:='Oferta actualizada';
  else title:='Nueva oferta';end if;
  recipient:=case when new.ultima_oferta_de='cliente' then new.socio_id else p.usuario_id end;
  notice_key:='oferta:'||new.id||':'||pg_catalog.txid_current();
 end if;
 if recipient is not null then
  insert into public.notificaciones(usuario_id,clave,titulo,mensaje,pedido_id,enviar_email)
  values(recipient,notice_key,title,'Tenés una novedad en tu pedido. Consultá el detalle en ChamBA.',p.id,false) on conflict(usuario_id,clave) do nothing;
 end if;
 return new;
end $$;
revoke all on function public.chamba_activity_notice() from public,anon,authenticated;
create trigger chamba_message_notice after insert on public.mensajes for each row execute function public.chamba_activity_notice();
create trigger chamba_offer_notice after insert or update of precio_ofertado,ultima_oferta_de on public.ofertas for each row execute function public.chamba_activity_notice();

commit;
