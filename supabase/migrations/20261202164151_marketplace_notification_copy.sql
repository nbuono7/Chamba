begin;
-- Only approved providers who can actually see the job receive its announcement.
create function public.chamba_job_notice_eligible(p_user uuid,p_job uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.usuarios u join public.pedidos p on p.id=p_job where u.id=p_user and u.tipo='socio' and u.estado='aprobado' and u.email_verificado and p.estado='nuevo' and p.usuario_id<>u.id
 and exists(select 1 from public.especialidades e where e.nombre=p.servicio and e.activa)
 and p.servicio=any(regexp_split_to_array(coalesce(u.especialidad,''),'\s*,\s*'))
 and not exists(select 1 from public.relaciones_socio r where r.cliente_id=p.usuario_id and r.socio_id=u.id and r.tipo='bloqueado')
 and ((p.socio_preferido_id=u.id) or (p.socio_preferido_id is null and exists(select 1 from public.ubicaciones x where x.usuario_id=u.id and x.predeterminada and x.lat is not null and x.lng is not null and p.lat is not null and p.lng is not null
 and 6371*2*asin(sqrt(least(1,power(sin(radians((p.lat-x.lat)::double precision)/2),2)+cos(radians(x.lat::double precision))*cos(radians(p.lat::double precision))*power(sin(radians((p.lng-x.lng)::double precision)/2),2))))<=15))));
$$;
alter table public.notificaciones add column push_titulo text;
alter table public.notificaciones add column push_mensaje text;
-- Only these templates are allowed onto the phone lock screen. No names, addresses or chat text.
create function public.chamba_notice_copy() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.pedidos;service text;
begin
 select * into p from public.pedidos where id=new.pedido_id;
 select nombre into service from public.especialidades where nombre=p.servicio and activa;
 service:=coalesce(service,'tu servicio');
 if new.clave like 'trabajo_disponible:%' then
  new.titulo:='¡Hay un nuevo trabajo!';new.mensaje:='Alguien necesita un servicio de '||service||'. Entrá a ChamBA para ver el pedido y hacer una oferta.';
 elsif new.clave like 'mensaje:%' then
  new.titulo:='¡Tenés un mensaje sin leer!';new.mensaje:='Hay un nuevo mensaje en tu conversación de '||service||'. Abrí ChamBA para responder.';
 elsif new.clave like 'oferta:%' then
  if new.usuario_id=p.usuario_id then new.titulo:='¡Tenés una oferta en '||service||'!';new.mensaje:='Revisá la propuesta y elegí cómo seguir con tu pedido.';
  else new.titulo:='¡Tenés una contraoferta!';new.mensaje:='El cliente respondió a tu propuesta de '||service||'. Entrá a ChamBA para revisarla.';end if;
 elsif new.clave=p.id::text||':pago' and new.usuario_id=p.profesional_id then
  new.titulo:='¡Tenés un trabajo pendiente!';new.mensaje:='Aceptaron tu oferta de '||service||'. Coordiná los detalles desde el chat del trabajo.';
 else return new;
 end if;
 new.push_titulo:=new.titulo;new.push_mensaje:=new.mensaje;
 -- Everyday activity uses inbox/push, independently of email delivery.
 new.enviar_email:=false;
 return new;
end $$;
create trigger chamba_notice_copy before insert on public.notificaciones for each row execute function public.chamba_notice_copy();
create function public.chamba_new_job_notice() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.estado<>'nuevo' then return new;end if;
 if tg_op='UPDATE' and old.estado='nuevo' then return new;end if;
 insert into public.notificaciones(usuario_id,clave,titulo,mensaje,pedido_id,enviar_email)
 select u.id,'trabajo_disponible:'||new.id||':'||coalesce(new.revision,0),'Nuevo trabajo','Hay un nuevo trabajo disponible.',new.id,false
 from public.usuarios u where u.tipo='socio' and u.estado='aprobado' and u.email_verificado and public.chamba_job_notice_eligible(u.id,new.id)
 on conflict(usuario_id,clave) do nothing;
 return new;
end $$;
create trigger chamba_new_job_notice after insert or update of estado on public.pedidos for each row execute function public.chamba_new_job_notice();
-- Keep the existing leases/session checks, adding safe copy and stale/unread filtering before sending.
alter function public.chamba_push_claim() rename to chamba_push_claim_before_copy;
create function public.chamba_push_claim() returns table(id uuid,notificacion_id uuid,usuario_id uuid,token text,estado text,ticket text,lease uuid,intentos integer,push_titulo text,push_mensaje text) language plpgsql security invoker set search_path='' as $$
declare delivery record;n public.notificaciones;
begin
 for delivery in select * from public.chamba_push_claim_before_copy() loop
  select * into n from public.notificaciones where notificaciones.id=delivery.notificacion_id;
  if delivery.estado='pendiente' and (n.leida_at is not null or (n.clave like 'trabajo_disponible:%' and not public.chamba_job_notice_eligible(delivery.usuario_id,n.pedido_id))) then
   update public.push_entregas set estado='cancelado',lease=null,lease_hasta=null where push_entregas.id=delivery.id and push_entregas.lease=delivery.lease;
  else
   id:=delivery.id;notificacion_id:=delivery.notificacion_id;usuario_id:=delivery.usuario_id;token:=delivery.token;estado:=delivery.estado;ticket:=delivery.ticket;lease:=delivery.lease;intentos:=delivery.intentos;push_titulo:=n.push_titulo;push_mensaje:=n.push_mensaje;return next;
  end if;
 end loop;
end $$;
revoke all on function public.chamba_job_notice_eligible(uuid,uuid),public.chamba_notice_copy(),public.chamba_new_job_notice(),public.chamba_push_claim() from public,anon,authenticated;
grant execute on function public.chamba_job_notice_eligible(uuid,uuid),public.chamba_notice_copy(),public.chamba_new_job_notice(),public.chamba_push_claim() to service_role;
commit;
