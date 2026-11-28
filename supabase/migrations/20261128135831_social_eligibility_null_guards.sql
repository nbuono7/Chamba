begin;
create or replace function public.chamba_competitor_offers(p_actor uuid,p_job uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.usuarios;p public.pedidos;result jsonb;
begin
 select * into u from public.usuarios where id=p_actor;
 select * into p from public.pedidos where id=p_job;
 if u.id is null or u.tipo is distinct from 'socio' or u.estado is distinct from 'aprobado' or u.email_verificado is distinct from true or p.id is null or p.estado is distinct from 'nuevo' or p.usuario_id=p_actor then raise exception 'No podés consultar las ofertas de este trabajo.';end if;
 if not exists(select 1 from public.especialidades where nombre=p.servicio and activa) or not p.servicio=any(regexp_split_to_array(coalesce(u.especialidad,''),'\s*,\s*')) then raise exception 'Trabajo no disponible.';end if;
 if exists(select 1 from public.relaciones_socio where cliente_id=p.usuario_id and socio_id=p_actor and tipo='bloqueado') then raise exception 'Trabajo no disponible.';end if;
 if p.socio_preferido_id is not null and p.socio_preferido_id<>p_actor then raise exception 'Trabajo no disponible.';end if;
 if p.socio_preferido_id is null and not exists(select 1 from public.ubicaciones x where x.usuario_id=p_actor and x.predeterminada and x.lat is not null and x.lng is not null and p.lat is not null and p.lng is not null and 6371*2*asin(sqrt(least(1,power(sin(radians((p.lat-x.lat)::double precision)/2),2)+cos(radians(x.lat::double precision))*cos(radians(p.lat::double precision))*power(sin(radians((p.lng-x.lng)::double precision)/2),2))))<=15) then raise exception 'Trabajo fuera de tu zona.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('precio_ofertado',precio_ofertado,'estado',estado,'propia',socio_id=p_actor,'ultima_oferta_de',ultima_oferta_de) order by precio_ofertado),'[]'::jsonb) into result from public.ofertas where pedido_id=p_job and estado in ('pendiente','negociando');
 return result;
end $$;
commit;
