begin;
select public.chamba_fin_lock();
create table public.promociones (
 id uuid primary key, codigo text unique not null, destinatario text not null check(destinatario in ('cliente','socio','empresa','profesionales','todos')),
 porcentaje integer not null check(porcentaje between 1 and 13), minimo_centavos bigint not null default 0 check(minimo_centavos between 0 and 10000000000),
 mensaje text not null check(length(mensaje) between 1 and 1000), motivo_privado text not null check(length(motivo_privado) between 1 and 2000),
 filtros jsonb not null default '{}', usuarios uuid[] not null default '{}',
 inicio timestamptz not null, fin timestamptz not null, estado text not null default 'borrador' check(estado in ('borrador','activa','pausada','baja')),
 creado_por uuid not null references public.usuarios(id), created_at timestamptz not null default clock_timestamp(), lanzado_at timestamptz,
 check(fin>inicio and isfinite(fin) and isfinite(inicio)),check(codigo ~ '^(AA[0-9]{3}|BB[A-Z0-9]{3}|CC[0-9]{3}|CHA[0-9]{3})$')
);
create table public.promociones_destinatarios (
 promocion_id uuid not null references public.promociones(id),usuario_id uuid not null references public.usuarios(id),
 primary key(promocion_id,usuario_id)
);
create index promociones_dest_usuario_idx on public.promociones_destinatarios(usuario_id);
create table public.promociones_activaciones (
 usuario_id uuid primary key references public.usuarios(id),promocion_id uuid not null references public.promociones(id)
);
create index promociones_activacion_camp_idx on public.promociones_activaciones(promocion_id);
create table public.promociones_usos (
 id uuid primary key default gen_random_uuid(),promocion_id uuid not null references public.promociones(id),usuario_id uuid not null references public.usuarios(id),
 pedido_id uuid not null references public.pedidos(id),rol text not null check(rol in ('cliente','profesional')),descuento bigint not null check(descuento>0),
 estado text not null default 'reservado' check(estado in ('reservado','utilizado','revertido')),created_at timestamptz not null default clock_timestamp(),
 unique(pedido_id,rol)
);
create unique index promociones_un_uso_idx on public.promociones_usos(promocion_id,usuario_id) where estado<>'revertido';
create index promociones_usos_usuario_idx on public.promociones_usos(usuario_id);
create index promociones_usos_pedido_idx on public.promociones_usos(pedido_id);
alter table public.promociones enable row level security;
alter table public.promociones_destinatarios enable row level security;
alter table public.promociones_activaciones enable row level security;
alter table public.promociones_usos enable row level security;
revoke all on public.promociones,public.promociones_destinatarios,public.promociones_activaciones,public.promociones_usos from public,anon,authenticated;
grant select,insert,update,delete on public.promociones,public.promociones_destinatarios,public.promociones_activaciones,public.promociones_usos to service_role;

create function public.chamba_campaign_audience(p_id uuid) returns setof uuid language sql stable security invoker set search_path='' as $$
 select u.id from public.usuarios u join public.promociones c on c.id=p_id
 cross join lateral (select extract(year from age((clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date,(to_jsonb(u)->>'fecha_nacimiento')::date))::integer edad,
 extract(year from age(clock_timestamp(),u.created_at))*12+extract(month from age(clock_timestamp(),u.created_at)) meses,
 (select count(*) from public.pedidos p where p.usuario_id=u.id) pedidos,
 (select count(*) from public.pedidos p where p.profesional_id=u.id and p.estado='completado') trabajos) a
 where u.tipo in ('cliente','socio') and u.estado in ('aprobado','pendiente') and u.email_verificado
 and (cardinality(c.usuarios)=0 or u.id=any(c.usuarios))
 and (c.destinatario='todos' or (c.destinatario='cliente' and u.tipo='cliente') or (c.destinatario='socio' and u.tipo='socio' and u.empresa is null) or (c.destinatario='empresa' and u.tipo='socio' and u.empresa is not null) or (c.destinatario='profesionales' and u.tipo='socio'))
 and (u.empresa is null or not(c.filtros?'edad_min' or c.filtros?'edad_max'))
 and (not(c.filtros?'edad_min') or a.edad>=(c.filtros->>'edad_min')::integer)
 and (not(c.filtros?'edad_max') or a.edad<=(c.filtros->>'edad_max')::integer)
 and (not(c.filtros?'meses_min') or a.meses>=(c.filtros->>'meses_min')::integer)
 and (not(c.filtros?'meses_max') or a.meses<=(c.filtros->>'meses_max')::integer)
 and (not(c.filtros?'pedidos_min') or a.pedidos>=(c.filtros->>'pedidos_min')::integer)
 and (not(c.filtros?'pedidos_max') or a.pedidos<=(c.filtros->>'pedidos_max')::integer)
 and (not(c.filtros?'trabajos_min') or a.trabajos>=(c.filtros->>'trabajos_min')::integer)
 and (not(c.filtros?'trabajos_max') or a.trabajos<=(c.filtros->>'trabajos_max')::integer);
$$;
create function public.chamba_campaign_manage(p_actor uuid,p_action text,p_id uuid,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.promociones; code text; prefix text; f jsonb; k text; n integer; ids uuid[]; tries integer:=0;
begin
 perform public.chamba_fin_lock();
 if not exists(select 1 from public.usuarios where id=p_actor and tipo='admin' and estado='aprobado' and email_verificado) then raise exception 'Solo administración.';end if;
 if p_action='crear' then
  select * into c from public.promociones where id=p_id;
  if c.id is not null then if c.creado_por<>p_actor then raise exception 'No autorizado.';end if;return to_jsonb(c);end if;
  if (p_data->>'porcentaje')::integer not between 1 and 13 or p_data->>'porcentaje' is null then raise exception 'Solo se permite del 1%% al 13%%.';end if;
  if p_data->>'destinatario' not in ('cliente','socio','empresa','profesionales','todos') then raise exception 'Destinatario inválido.';end if;
  f:=coalesce(p_data->'filtros','{}');if jsonb_typeof(f)<>'object' then raise exception 'Filtros inválidos.';end if;
  for k in select jsonb_object_keys(f) loop
   if k not in ('edad_min','edad_max','meses_min','meses_max','pedidos_min','pedidos_max','trabajos_min','trabajos_max') or (f->>k)!~'^\d{1,6}$' or f->>k is null then raise exception 'Filtro inválido.';end if;
  end loop;
  foreach k in array array['edad','meses','pedidos','trabajos'] loop
   if (f->>(k||'_min'))::integer>(f->>(k||'_max'))::integer then raise exception 'Rango invertido.';end if;
  end loop;
  select coalesce(array_agg(x::uuid),'{}') into ids from jsonb_array_elements_text(coalesce(p_data->'usuarios','[]')) x;
  if cardinality(ids)>500 then raise exception 'Hasta 500 destinatarios específicos.';end if;
  prefix:=case p_data->>'destinatario' when 'cliente' then 'AA' when 'socio' then 'BB' when 'empresa' then 'CC' else 'CHA' end;
  loop
   code:=prefix||case when prefix='BB' then upper(substr(replace(gen_random_uuid()::text,'-',''),1,3)) else lpad(floor(random()*1000)::text,3,'0') end;
   exit when not exists(select 1 from public.promociones where codigo=code);tries:=tries+1;if tries>1000 then raise exception 'No quedan códigos disponibles con este prefijo.';end if;
  end loop;
  insert into public.promociones(id,codigo,destinatario,porcentaje,minimo_centavos,mensaje,motivo_privado,filtros,usuarios,inicio,fin,creado_por)
  values(p_id,code,p_data->>'destinatario',(p_data->>'porcentaje')::integer,coalesce((p_data->>'minimo_centavos')::bigint,0),btrim(p_data->>'mensaje'),btrim(p_data->>'motivo_privado'),f,ids,(p_data->>'inicio')::timestamptz,(p_data->>'fin')::timestamptz,p_actor) returning * into c;
 else
  select * into c from public.promociones where id=p_id for update;
  if c.id is null then raise exception 'Campaña inexistente.';end if;
  if p_action='lanzar' and c.lanzado_at is not null then return to_jsonb(c);end if;
  if p_action='audiencia' then return jsonb_build_object('cantidad',(select count(*) from public.chamba_campaign_audience(p_id)));end if;
  if p_action='lanzar' and c.estado='borrador' then
   if c.fin<=clock_timestamp() then raise exception 'La campaña ya venció.';end if;
   insert into public.promociones_destinatarios select p_id,x from public.chamba_campaign_audience(p_id) x;
   get diagnostics n=row_count;if n=0 then raise exception 'No hay destinatarios que cumplan los filtros.';end if;
   update public.promociones set estado='activa',lanzado_at=clock_timestamp() where id=p_id;
   if coalesce((p_data->>'notificar')::boolean,false) then
    insert into public.notificaciones(usuario_id,clave,titulo,mensaje,enviar_email)
    select usuario_id,'promo:'||p_id,'Tenés un beneficio en ChamBA',c.mensaje||' Código: '||c.codigo||'. Consultá vigencia y condiciones en Códigos y bonos.',false from public.promociones_destinatarios where promocion_id=p_id on conflict(usuario_id,clave) do nothing;
   end if;
  elsif p_action='pausar' and c.estado='activa' then update public.promociones set estado='pausada' where id=p_id;
  elsif p_action='reactivar' and c.estado='pausada' and c.fin>clock_timestamp() then update public.promociones set estado='activa' where id=p_id;
  elsif p_action='baja' then update public.promociones set estado='baja' where id=p_id;
  else raise exception 'No se puede realizar esa acción en el estado actual.';end if;
 end if;
 insert into public.auditoria(actor_id,accion,datos) values(p_actor,'campana_'||p_action,jsonb_build_object('promocion_id',p_id));
 select * into c from public.promociones where id=p_id;return to_jsonb(c);
end $$;

-- Published audience is frozen at launch. Eligibility is still checked by account type and state at use.
create function public.chamba_campaign_valid(p_actor uuid,p_id uuid,p_role text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.promociones c join public.promociones_destinatarios d on d.promocion_id=c.id join public.usuarios u on u.id=d.usuario_id
 where c.id=p_id and u.id=p_actor and u.email_verificado and u.estado in ('aprobado','pendiente') and c.estado='activa' and c.inicio<=clock_timestamp() and c.fin>clock_timestamp()
 and ((p_role='cliente' and (c.destinatario='todos' or (c.destinatario='cliente' and u.tipo='cliente')))
 or (p_role='profesional' and u.tipo='socio' and u.estado='aprobado' and (c.destinatario in ('todos','profesionales') or (c.destinatario='socio' and u.empresa is null) or (c.destinatario='empresa' and u.empresa is not null))))
 and not exists(select 1 from public.promociones_usos x where x.promocion_id=c.id and x.usuario_id=u.id and x.estado<>'revertido'));
$$;
create function public.chamba_campaign_activate(p_actor uuid,p_code text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare cid uuid;
begin
 perform public.chamba_fin_lock();
 if p_code='' then delete from public.promociones_activaciones where usuario_id=p_actor;return jsonb_build_object('ok',true);end if;
 select id into cid from public.promociones where codigo=upper(btrim(p_code));
 if not public.chamba_campaign_valid(p_actor,cid,'profesional') then raise exception 'Código no disponible para tu cuenta profesional.';end if;
 insert into public.promociones_activaciones values(p_actor,cid) on conflict(usuario_id) do update set promocion_id=excluded.promocion_id;
 return jsonb_build_object('ok',true);
end $$;
create function public.chamba_promo_quote(p_actor uuid,p_offer uuid,p_code text default '') returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.pedidos;o public.ofertas;c public.chamba_config;policy public.promociones_politica;cp public.promociones;sp public.promociones;total bigint;fee bigint;reserve bigint;budget bigint;dc bigint:=0;ds bigint:=0;result jsonb;
begin
 select * into o from public.ofertas where id=p_offer;select * into p from public.pedidos where id=o.pedido_id;
 if p.usuario_id is distinct from p_actor or p.estado<>'nuevo' or o.estado not in ('pendiente','negociando') or o.ultima_oferta_de<>'socio' then raise exception 'La oferta no está disponible.';end if;
 select * into c from public.chamba_config;select * into policy from public.promociones_politica;
 total:=round(o.precio_ofertado*100);fee:=greatest(round(total::numeric*c.comision_bps/10000),c.minimo_centavos);
 reserve:=ceil(total::numeric*policy.reserva_procesador_bps/10000);budget:=greatest(0,least(floor(total::numeric*policy.porcentaje_habilitado_maximo/100),fee-reserve));
 if btrim(coalesce(p_code,''))<>'' then
  select * into cp from public.promociones where codigo=upper(btrim(p_code));
  if not public.chamba_campaign_valid(p_actor,cp.id,'cliente') or total<cp.minimo_centavos then raise exception 'Código no disponible para esta cuenta o importe.';end if;
  dc:=floor(total::numeric*cp.porcentaje/100);if dc>budget then raise exception 'El descuento supera el margen disponible.';end if;
 end if;
 select c2.* into sp from public.promociones c2 join public.promociones_activaciones a on a.promocion_id=c2.id where a.usuario_id=o.socio_id;
 if public.chamba_campaign_valid(o.socio_id,sp.id,'profesional') and total>=sp.minimo_centavos then
  ds:=floor(total::numeric*sp.porcentaje/100);if ds>budget-dc then ds:=0;end if;
 end if;
 result:=jsonb_build_object('bruto_centavos',total,'descuento_centavos',dc,'beneficio_profesional_centavos',ds,'pagar_centavos',total-dc,'comision_centavos',fee-dc-ds,'neto_profesional_centavos',total-fee+ds,
 'promocion_cliente',case when dc>0 then cp.id end,'promocion_profesional',case when ds>0 then sp.id end,'reserva_centavos',reserve,'codigo_cliente',coalesce(cp.codigo,''));
 return result||jsonb_build_object('revision',md5(result::text||to_jsonb(c)::text),'simulacion',true);
end $$;

create or replace function public.chamba_job_action(p_actor uuid,p_action text,p_id uuid,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.pedidos; e public.custodias; cfg public.chamba_config; result jsonb; pid uuid; t timestamptz; fee bigint; total bigint; promo jsonb;
begin
 perform public.chamba_fin_lock();t:=clock_timestamp();
 if not exists(select 1 from public.usuarios where id=p_actor and (estado='aprobado' or (tipo='socio' and estado='pendiente')) and email_verificado) then raise exception 'Cuenta no habilitada.';end if;
 if p_action in ('accept','counter','partner_agree','reject') then select pedido_id into pid from public.ofertas where id=p_id;else pid:=p_id;end if;
 select * into p from public.pedidos where id=pid for update;

 if exists(select 1 from public.usuarios where id=p_actor and estado='pendiente') and (p.usuario_id is distinct from p_actor or p_action not in ('accept','counter','cancel','restart','archive','rate')) then raise exception 'Tu cuenta profesional está en revisión. Solo podés contratar servicios.';end if;
 select * into e from public.custodias where pedido_id=pid for update;
 select * into cfg from public.chamba_config;
 if p_action='accept' then
 if e.pedido_id is not null then
 if p.usuario_id is distinct from p_actor or not exists(select 1 from public.ofertas where id=p_id and estado='aceptada' and socio_id=e.socio_id) then raise exception 'No podés confirmar esta oferta.';end if;
 return jsonb_build_object('ok',true,'duplicate',true,'codigo',p.codigo_verificacion);end if;
 if p_data->>'aviso_version' is distinct from 'custodia-v2' or p_data->'acepto_aviso' is distinct from 'true'::jsonb then raise exception 'Leé y aceptá las condiciones del código y la custodia antes de confirmar.';end if;
 promo:=public.chamba_promo_quote(p_actor,p_id,coalesce(p_data->>'codigo_promocional',''));
 if (promo->>'descuento_centavos')::bigint>0 or (promo->>'beneficio_profesional_centavos')::bigint>0 or p_data?'promo_revision' then
  if p_data->>'promo_revision' is distinct from promo->>'revision' then raise exception 'El beneficio o el importe cambió. Revisá el pago nuevamente.';end if;
 end if;
 result:=public.chamba_job_action_legacy(p_actor,p_action,p_id,p_data);
 select * into p from public.pedidos where id=pid;
 total:=(promo->>'pagar_centavos')::bigint;fee:=(promo->>'comision_centavos')::bigint;
 if fee>=total then raise exception 'El importe debe superar la comisión mínima.';end if;
 update public.usuarios set saldo_bloqueado=saldo_bloqueado-p.precio_socio+(total-fee)/100.0 where id=p.profesional_id;
 update public.pedidos set precio_cliente=total/100.0,comision=fee/100.0,precio_socio=(total-fee)/100.0 where id=pid;
 -- Correct the just-created compatibility movement within the same transaction, never a historical entry.
 update public.movimientos_simulados set monto=(total-fee)/100.0 where pedido_id=pid and revision=p.revision and tipo='bloqueo';
 insert into public.custodias(pedido_id,cliente_id,socio_id,total,comision,estado,pagado_at,codigo_hasta,configuracion,aviso_aceptado_at)
 values(pid,p.usuario_id,p.profesional_id,total,fee,'pendiente_codigo',t,t+make_interval(days=>cfg.codigo_dias),to_jsonb(cfg)||jsonb_build_object('promocion',promo),t);
 if promo->>'promocion_cliente' is not null then
 insert into public.promociones_usos(promocion_id,usuario_id,pedido_id,rol,descuento) values((promo->>'promocion_cliente')::uuid,p_actor,pid,'cliente',(promo->>'descuento_centavos')::bigint);end if;
 if promo->>'promocion_profesional' is not null then
 insert into public.promociones_usos(promocion_id,usuario_id,pedido_id,rol,descuento) values((promo->>'promocion_profesional')::uuid,p.profesional_id,pid,'profesional',(promo->>'beneficio_profesional_centavos')::bigint);end if;
 perform public.chamba_post(pid||':pago','externo_simulado','custodia:'||pid,total,pid,p.usuario_id,p_actor,'pago',jsonb_build_object('estado_nuevo','pendiente_codigo','aviso_version','custodia-v2','promocion',promo));
 perform public.chamba_notify(array[p.usuario_id,p.profesional_id],pid||':pago','Pago simulado confirmado','El total está en custodia. Ingresá el código al terminar el trabajo, antes de '||(t+make_interval(days=>cfg.codigo_dias))||'. Sin código, se devuelve íntegro al Cliente.',pid);
 return result;
 elsif p_action='finish' and e.pedido_id is not null then
 if p_actor is distinct from e.socio_id then raise exception 'Solo el socio asignado puede ingresar el código.';end if;
 if e.codigo_at is not null then return jsonb_build_object('ok',true,'duplicate',true,'mensaje','El código ya fue registrado. Consultá el estado de la custodia.');end if;
 if e.estado<>'pendiente_codigo' or t>=e.codigo_hasta then raise exception 'El plazo del código terminó. Corresponde devolver el total al Cliente.';end if;
 if coalesce(p.intentos_codigo,0)>=4 then raise exception 'Límite de intentos alcanzado. Contactá a ChamBA.';end if;
 if p.codigo_verificacion is distinct from p_data->>'codigo' then update public.pedidos set intentos_codigo=coalesce(intentos_codigo,0)+1 where id=pid;return jsonb_build_object('error','Código incorrecto. Revisalo con el cliente.');end if;
 update public.custodias set estado='retenido',codigo_at=t,reclamo_hasta=t+make_interval(hours=>(e.configuracion->>'retencion_horas')::int) where pedido_id=pid;
 update public.pedidos set codigo_usado=true,estado='completado' where id=pid;
 update public.usuarios set trabajos_completados=coalesce(trabajos_completados,0)+1 where id=p_actor;
 insert into public.auditoria(actor_id,accion,pedido_id,datos) values(p_actor,'codigo_confirmado',pid,jsonb_build_object('estado_anterior','pendiente_codigo','estado_nuevo','retenido'));
 perform public.chamba_notify(array[e.cliente_id,e.socio_id],pid||':codigo','Trabajo confirmado','El dinero queda retenido durante '||(e.configuracion->>'retencion_horas')||' horas corridas. El Cliente puede reclamar dentro de ese plazo; sin reclamo, el saldo se libera al Socio.',pid);
 return jsonb_build_object('ok',true,'mensaje','Código confirmado. El saldo queda retenido durante 48 horas corridas.');
 elsif p_action in ('restart','admin_cancel','cancel') and e.pedido_id is not null then
 raise exception 'Este trabajo tiene historial de custodia. Gestioná el dinero desde su legajo; no se puede reiniciar ni borrar.';
 end if;
 result:=public.chamba_job_action_legacy(p_actor,p_action,p_id,p_data);
 if p_action in ('offer','counter') then
 total:=round((result->>'precio_ofertado')::numeric*100);fee:=greatest(round(total::numeric*cfg.comision_bps/10000),cfg.minimo_centavos);
 if fee>=total then raise exception 'El importe debe superar la comisión mínima.';end if;
 update public.ofertas set comision=fee/100.0,precio_neto=(total-fee)/100.0 where id=(result->>'id')::uuid;
 result:=result||jsonb_build_object('comision',fee/100.0,'precio_neto',(total-fee)/100.0);
 elsif p_action='finish' and e.pedido_id is null and not coalesce(p.codigo_usado,false) and not (result ? 'error') then
 -- Grandfathered jobs retain the old completion flow. Register today's release, not a fictional historical payment date.
 perform public.chamba_post(p.id||':legacy_neto','apertura_historica','disponible:'||p.profesional_id,round(p.precio_socio*100)::bigint,p.id,p.profesional_id,p_actor,'liberacion_anterior');
 perform public.chamba_post(p.id||':legacy_comision','apertura_historica','comisiones',round(p.comision*100)::bigint,p.id,null,p_actor,'comision_anterior');
 insert into public.saldo_lotes(titular_id,pedido_id,inicial,restante) values(p.profesional_id,p.id,round(p.precio_socio*100),round(p.precio_socio*100));
 end if;
 return result;
end $$;


create function public.chamba_accept_promo_quote(p_actor uuid,p_offer uuid,p_price numeric,p_config jsonb,p_code text,p_promo_code text,p_revision text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.ofertas;p public.pedidos;e public.custodias;c public.chamba_config;
begin
 perform public.chamba_fin_lock();
 select * into o from public.ofertas where id=p_offer;select * into p from public.pedidos where id=o.pedido_id;
 if p.usuario_id is distinct from p_actor then raise exception 'No autorizado.';end if;
 select * into e from public.custodias where pedido_id=p.id;
 if e.pedido_id is not null then
  if o.estado<>'aceptada' or e.socio_id<>o.socio_id then raise exception 'Ya se contrató otra oferta.';end if;
  return jsonb_build_object('ok',true,'duplicate',true,'codigo',p.codigo_verificacion);
 end if;
 select * into c from public.chamba_config;
 if o.precio_ofertado is distinct from p_price or jsonb_build_object('codigo_dias',c.codigo_dias,'retencion_horas',c.retencion_horas,'comision_bps',c.comision_bps,'minimo_centavos',c.minimo_centavos) is distinct from (p_config-'id') then raise exception 'El precio o las condiciones cambiaron.';end if;
 return public.chamba_job_action(p_actor,'accept',p_offer,jsonb_build_object('codigo',p_code,'acepto_aviso',true,'aviso_version','custodia-v2','codigo_promocional',p_promo_code,'promo_revision',p_revision));
end $$;
alter function public.chamba_settle(uuid,bigint,text,uuid,uuid) rename to chamba_settle_before_promotions;
create function public.chamba_settle(p_job uuid,p_client bigint,p_reason text,p_actor uuid default null,p_claim uuid default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 result:=public.chamba_settle_before_promotions(p_job,p_client,p_reason,p_actor,p_claim);
 if not coalesce((result->>'duplicate')::boolean,false) then
  update public.promociones_usos set estado=case when p_reason='sin_codigo' then 'revertido' else 'utilizado' end where pedido_id=p_job and estado='reservado';
 end if;
 return result;
end $$;
revoke all on function public.chamba_campaign_audience(uuid),public.chamba_campaign_manage(uuid,text,uuid,jsonb),public.chamba_campaign_valid(uuid,uuid,text),public.chamba_campaign_activate(uuid,text),public.chamba_promo_quote(uuid,uuid,text),public.chamba_accept_promo_quote(uuid,uuid,numeric,jsonb,text,text,text),public.chamba_settle(uuid,bigint,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.chamba_campaign_audience(uuid),public.chamba_campaign_manage(uuid,text,uuid,jsonb),public.chamba_campaign_valid(uuid,uuid,text),public.chamba_campaign_activate(uuid,text),public.chamba_promo_quote(uuid,uuid,text),public.chamba_accept_promo_quote(uuid,uuid,numeric,jsonb,text,text,text),public.chamba_settle(uuid,bigint,text,uuid,uuid) to service_role;
create function public.chamba_campaign_list(p_actor uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.usuarios where id=p_actor and tipo='admin' and estado='aprobado' and email_verificado) then raise exception 'Solo administración.';end if;
 return coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'destinatarios',(select count(*) from public.promociones_destinatarios d where d.promocion_id=c.id),
 'usos',(select count(*) from public.promociones_usos u where u.promocion_id=c.id and u.estado<>'revertido'),
 'completados',(select count(*) from public.promociones_usos u where u.promocion_id=c.id and u.estado='utilizado'),
 'bonificado_centavos',(select coalesce(sum(u.descuento),0) from public.promociones_usos u where u.promocion_id=c.id and u.estado='utilizado'),
 'comision_efectiva_centavos',(select coalesce(sum(e.comision),0) from public.custodias e where e.pedido_id in (select u.pedido_id from public.promociones_usos u where u.promocion_id=c.id and u.estado='utilizado')),
 'neto_estimado_centavos',(select coalesce(sum(e.comision-coalesce((e.configuracion->'promocion'->>'reserva_centavos')::bigint,0)),0) from public.custodias e where e.pedido_id in (select u.pedido_id from public.promociones_usos u where u.promocion_id=c.id and u.estado='utilizado'))
 ) order by c.created_at desc) from public.promociones c),'[]'::jsonb);
end $$;
revoke all on function public.chamba_campaign_list(uuid) from public,anon,authenticated;
grant execute on function public.chamba_campaign_list(uuid) to service_role;
commit;
