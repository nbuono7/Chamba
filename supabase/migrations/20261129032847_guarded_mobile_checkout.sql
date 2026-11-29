begin;
create function public.chamba_accept_quote(p_actor uuid,p_offer uuid,p_price numeric,p_config jsonb,p_code text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare pid uuid;p public.pedidos;o public.ofertas;c public.chamba_config;
begin
 perform public.chamba_fin_lock();
 select pedido_id into pid from public.ofertas where id=p_offer;
 select * into p from public.pedidos where id=pid for update;
 if p.usuario_id is distinct from p_actor then raise exception 'No autorizado.';end if;
 select * into o from public.ofertas where id=p_offer for update;
 select * into c from public.chamba_config;
 if o.precio_ofertado is distinct from p_price then raise exception 'El precio cambió.';end if;
 if jsonb_build_object('codigo_dias',c.codigo_dias,'retencion_horas',c.retencion_horas,'comision_bps',c.comision_bps,'minimo_centavos',c.minimo_centavos) is distinct from (p_config - 'id') then raise exception 'Las condiciones cambiaron.';end if;
 return public.chamba_job_action(p_actor,'accept',p_offer,jsonb_build_object('codigo',p_code,'acepto_aviso',true,'aviso_version','custodia-v2'));
end $$;
revoke all on function public.chamba_accept_quote(uuid,uuid,numeric,jsonb,text) from public,anon,authenticated;
grant execute on function public.chamba_accept_quote(uuid,uuid,numeric,jsonb,text) to service_role;
commit;
