begin;
-- Close chat atomically with completion, and prevent reopening completed jobs.
create function public.chamba_close_finished_chat() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.codigo_usado is true or new.estado in ('completado','cancelado') or (tg_op='UPDATE' and (old.codigo_usado is true or old.estado='completado')) then new.chat_habilitado:=false;end if;
 return new;
end $$;
create trigger chamba_close_finished_chat before insert or update on public.pedidos for each row execute function public.chamba_close_finished_chat();
update public.pedidos set chat_habilitado=false where chat_habilitado and (codigo_usado or estado in ('completado','cancelado'));

-- Durable, deduplicated notification; the relationship and notice commit together.
create function public.chamba_favorite_notice() returns trigger language plpgsql security invoker set search_path='' as $$
declare display_name text;
begin
 if new.tipo='favorito' and (tg_op='INSERT' or old.tipo is distinct from 'favorito') then
 select nombre into display_name from public.usuarios where id=new.cliente_id;
 perform public.chamba_notify(array[new.socio_id],'favorito:'||new.cliente_id||':'||new.socio_id,'Te eligieron como favorito',coalesce(display_name,'Un cliente')||' te agregó a sus favoritos. Sus pedidos se destacarán en dorado.');
 end if;
 return new;
end $$;
create trigger chamba_favorite_notice after insert or update on public.relaciones_socio for each row execute function public.chamba_favorite_notice();

-- Same eligibility checks as sending a quote; only anonymous proposal amounts escape.
create function public.chamba_competitor_offers(p_actor uuid,p_job uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.usuarios;p public.pedidos;result jsonb;
begin
 select * into u from public.usuarios where id=p_actor;
 select * into p from public.pedidos where id=p_job;
 if u.id is null or u.tipo<>'socio' or u.estado<>'aprobado' or u.email_verificado is distinct from true or p.id is null or p.estado<>'nuevo' or p.usuario_id=p_actor then raise exception 'No podés consultar las ofertas de este trabajo.';end if;
 if not exists(select 1 from public.especialidades where nombre=p.servicio and activa) or not p.servicio=any(regexp_split_to_array(coalesce(u.especialidad,''),'\s*,\s*')) then raise exception 'Trabajo no disponible.';end if;
 if exists(select 1 from public.relaciones_socio where cliente_id=p.usuario_id and socio_id=p_actor and tipo='bloqueado') then raise exception 'Trabajo no disponible.';end if;
 if p.socio_preferido_id is not null and p.socio_preferido_id<>p_actor then raise exception 'Trabajo no disponible.';end if;
 if p.socio_preferido_id is null and not exists(select 1 from public.ubicaciones x where x.usuario_id=p_actor and x.predeterminada and x.lat is not null and x.lng is not null and p.lat is not null and p.lng is not null and 6371*2*asin(sqrt(least(1,power(sin(radians((p.lat-x.lat)::double precision)/2),2)+cos(radians(x.lat::double precision))*cos(radians(p.lat::double precision))*power(sin(radians((p.lng-x.lng)::double precision)/2),2))))<=15) then raise exception 'Trabajo fuera de tu zona.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('precio_ofertado',precio_ofertado,'estado',estado,'propia',socio_id=p_actor,'ultima_oferta_de',ultima_oferta_de) order by precio_ofertado),'[]'::jsonb) into result from public.ofertas where pedido_id=p_job and estado in ('pendiente','negociando');
 return result;
end $$;
revoke all on function public.chamba_close_finished_chat(), public.chamba_favorite_notice(), public.chamba_competitor_offers(uuid,uuid) from public,anon,authenticated;
grant execute on function public.chamba_close_finished_chat(), public.chamba_favorite_notice(), public.chamba_competitor_offers(uuid,uuid) to service_role;
commit;
