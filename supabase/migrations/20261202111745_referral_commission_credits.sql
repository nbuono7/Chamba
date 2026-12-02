begin;
select public.chamba_fin_lock();
-- Referral campaigns reuse the existing private audience and lifecycle, but never redeem as coupons.
create table public.referidos_config (
 promocion_id uuid primary key references public.promociones(id), bono_centavos bigint not null check(bono_centavos between 1 and 100000000),
 max_por_persona integer not null check(max_por_persona between 1 and 100)
);
create table public.referidos_invitaciones (
 id uuid primary key default gen_random_uuid(), promocion_id uuid not null references public.referidos_config(promocion_id),
 usuario_id uuid not null references public.usuarios(id),codigo text unique not null check(codigo ~ '^RF[A-F0-9]{16}$'),unique(promocion_id,usuario_id)
);
create index referidos_invitaciones_usuario_idx on public.referidos_invitaciones(usuario_id);
create table public.referidos_atribuciones (
 id uuid primary key default gen_random_uuid(),invitacion_id uuid not null references public.referidos_invitaciones(id),
 invitado_id uuid unique not null references public.usuarios(id),identidad text unique not null,
 bono_centavos bigint not null check(bono_centavos>0),created_at timestamptz not null default clock_timestamp(),
 acreditado_at timestamptz,pedido_habilitante uuid references public.pedidos(id),
 check((acreditado_at is null)=(pedido_habilitante is null))
);
create index referidos_atribuciones_invitacion_idx on public.referidos_atribuciones(invitacion_id);
create index referidos_atribuciones_pedido_idx on public.referidos_atribuciones(pedido_habilitante);
create table public.referidos_usos (
 atribucion_id uuid not null references public.referidos_atribuciones(id),pedido_id uuid not null references public.pedidos(id),
 centavos bigint not null check(centavos>0),estado text not null check(estado in ('reservado','utilizado','revertido')),
 created_at timestamptz not null default clock_timestamp(),primary key(atribucion_id,pedido_id)
);
create index referidos_usos_pedido_idx on public.referidos_usos(pedido_id);
alter table public.referidos_config enable row level security;
alter table public.referidos_invitaciones enable row level security;
alter table public.referidos_atribuciones enable row level security;
alter table public.referidos_usos enable row level security;
revoke all on public.referidos_config,public.referidos_invitaciones,public.referidos_atribuciones,public.referidos_usos from public,anon,authenticated;
grant select,insert,update,delete on public.referidos_config,public.referidos_invitaciones,public.referidos_atribuciones,public.referidos_usos to service_role;

alter function public.chamba_campaign_manage(uuid,text,uuid,jsonb) rename to chamba_campaign_manage_before_referrals;
create function public.chamba_campaign_manage(p_actor uuid,p_action text,p_id uuid,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; existing boolean;
begin
 perform public.chamba_fin_lock();
 existing:=exists(select 1 from public.promociones where id=p_id);
 result:=public.chamba_campaign_manage_before_referrals(p_actor,p_action,p_id,p_data);
 if p_action='crear' and not existing and p_data?'bono_referido_centavos' then
  if p_data->>'destinatario' not in ('socio','empresa','profesionales') then raise exception 'Los referidos son para socios y empresas.';end if;
  insert into public.referidos_config values(p_id,(p_data->>'bono_referido_centavos')::bigint,(p_data->>'max_referidos')::integer);
 end if;
 if p_action='lanzar' and exists(select 1 from public.referidos_config where promocion_id=p_id) then
  insert into public.referidos_invitaciones(promocion_id,usuario_id,codigo)
  select p_id,d.usuario_id,'RF'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)) from public.promociones_destinatarios d where d.promocion_id=p_id on conflict(promocion_id,usuario_id) do nothing;
  update public.notificaciones set mensaje='Tenés una campaña de referidos disponible. Consultá tu enlace personal, vigencia y condiciones en Códigos y bonos.' where clave='promo:'||p_id;
 end if;
 return result;
end $$;
alter function public.chamba_campaign_valid(uuid,uuid,text) rename to chamba_campaign_valid_before_referrals;
create function public.chamba_campaign_valid(p_actor uuid,p_id uuid,p_role text) returns boolean language sql stable security invoker set search_path='' as $$
 select not exists(select 1 from public.referidos_config where promocion_id=p_id) and public.chamba_campaign_valid_before_referrals(p_actor,p_id,p_role);
$$;
alter function public.chamba_campaign_list(uuid) rename to chamba_campaign_list_before_referrals;
create function public.chamba_campaign_list(p_actor uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare base jsonb;
begin
 base:=public.chamba_campaign_list_before_referrals(p_actor);
 return coalesce((select jsonb_agg(c||jsonb_build_object('referidos',case when r.promocion_id is null then null else to_jsonb(r)||jsonb_build_object(
 'inscriptos',(select count(*) from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id where i.promocion_id=r.promocion_id),
 'acreditados',(select count(*) from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id where i.promocion_id=r.promocion_id and a.acreditado_at is not null),
 'credito_otorgado_centavos',(select coalesce(sum(a.bono_centavos),0) from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id where i.promocion_id=r.promocion_id and a.acreditado_at is not null),
 'credito_utilizado_centavos',(select coalesce(sum(u.centavos),0) from public.referidos_usos u join public.referidos_atribuciones a on a.id=u.atribucion_id join public.referidos_invitaciones i on i.id=a.invitacion_id where i.promocion_id=r.promocion_id and u.estado='utilizado')) end)) from jsonb_array_elements(base) c left join public.referidos_config r on r.promocion_id=(c->>'id')::uuid),'[]');
end $$;
create function public.chamba_ref_identity(p_user jsonb) returns text language sql immutable security invoker set search_path='' as $$
 select case when nullif(p_user->'empresa','null') is not null then 'CUIT:'||regexp_replace(coalesce(p_user->'empresa'->>'cuit',''),'[^0-9]','','g') else 'DNI:'||regexp_replace(coalesce(p_user->>'dni',''),'[^0-9]','','g') end;
$$;
alter function public.chamba_register(jsonb,jsonb) rename to chamba_register_before_referrals;
create function public.chamba_register(p_user jsonb,p_locations jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;i public.referidos_invitaciones;c public.promociones;r public.referidos_config;identity_key text;code text;
begin
 perform public.chamba_fin_lock();code:=upper(btrim(coalesce(p_user->>'codigo_referido','')));
 if code<>'' then
  select * into i from public.referidos_invitaciones where codigo=code;
  select * into c from public.promociones where id=i.promocion_id;select * into r from public.referidos_config where promocion_id=c.id;
  if i.id is null or p_user->>'tipo' is distinct from 'socio' or c.estado<>'activa' or c.inicio>clock_timestamp() or c.fin<=clock_timestamp() or not exists(select 1 from public.usuarios where id=i.usuario_id and tipo='socio' and estado='aprobado' and email_verificado) then raise exception 'Invitación no disponible. Revisá el código o continuá sin referido.';end if;
  identity_key:=public.chamba_ref_identity(p_user);
  if identity_key !~ '^(DNI:[0-9]{7,8}|CUIT:[0-9]{11})$' then raise exception 'Revisá el DNI o CUIT del referido.';end if;
  if (p_user->>'id')::uuid=i.usuario_id or exists(select 1 from public.usuarios u where public.chamba_ref_identity(to_jsonb(u))=identity_key or (nullif(regexp_replace(p_user->>'dni','[^0-9]','','g'),'') is not null and regexp_replace(coalesce(u.dni,''),'[^0-9]','','g')=regexp_replace(p_user->>'dni','[^0-9]','','g'))) or exists(select 1 from public.referidos_atribuciones where identidad=identity_key) then raise exception 'El referido debe ser una persona o empresa nueva, sin otra cuenta registrada.';end if;
  if (select count(*) from public.referidos_atribuciones where invitacion_id=i.id)>=r.max_por_persona then raise exception 'Esta invitación alcanzó su límite de registros.';end if;
 end if;
 result:=public.chamba_register_before_referrals(p_user-'codigo_referido',p_locations);
 if code<>'' then
  insert into public.referidos_atribuciones(invitacion_id,invitado_id,identidad,bono_centavos) values(i.id,(p_user->>'id')::uuid,identity_key,r.bono_centavos);
  insert into public.auditoria(accion,datos) values('referido_inscripto',jsonb_build_object('invitacion_id',i.id,'invitado_id',p_user->>'id'));
 end if;
 return result;
end $$;

create function public.chamba_ref_available(p_user uuid) returns bigint language sql stable security invoker set search_path='' as $$
 select coalesce(sum(a.bono_centavos-coalesce((select sum(u.centavos) from public.referidos_usos u where u.atribucion_id=a.id and u.estado<>'revertido'),0)),0)::bigint
 from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id where i.usuario_id=p_user and a.acreditado_at is not null;
$$;
create function public.chamba_ref_award() returns integer language plpgsql security invoker set search_path='' as $$
declare item record;j uuid;n integer:=0;
begin
 perform public.chamba_fin_lock();
 for item in select a.*,i.usuario_id from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id
 join public.usuarios u on u.id=a.invitado_id join public.usuarios inviter on inviter.id=i.usuario_id
 where a.acreditado_at is null and u.tipo='socio' and u.estado='aprobado' and u.email_verificado and inviter.tipo='socio' and inviter.estado='aprobado' and inviter.email_verificado
 and exists(select 1 from public.custodias e join public.pedidos p on p.id=e.pedido_id where e.socio_id=a.invitado_id and e.codigo_at is not null and e.liquidado_at is not null and p.estado='completado' and e.estado in ('disponible','repartido') and e.cliente_id<>i.usuario_id and e.pagado_at>=a.created_at)
 order by a.created_at,a.id limit 100 loop
  select e.pedido_id into j from public.custodias e join public.pedidos p on p.id=e.pedido_id
  where e.socio_id=item.invitado_id and e.codigo_at is not null and e.liquidado_at is not null and e.estado in ('disponible','repartido') and p.estado='completado' and e.cliente_id<>item.usuario_id and e.pagado_at>=item.created_at
  and exists(select 1 from public.libro_contable l where l.pedido_id=e.pedido_id and l.destino='disponible:'||item.invitado_id and l.centavos>0)
  order by e.liquidado_at,e.pedido_id limit 1;
  if j is not null then
   update public.referidos_atribuciones set acreditado_at=clock_timestamp(),pedido_habilitante=j where id=item.id and acreditado_at is null;
   insert into public.auditoria(accion,pedido_id,datos) values('referido_acreditado',j,jsonb_build_object('atribucion_id',item.id,'titular_id',item.usuario_id,'credito_centavos',item.bono_centavos));
   insert into public.notificaciones(usuario_id,clave,titulo,mensaje,enviar_email) values(item.usuario_id,'referido:'||item.id,'Tu referido completó su primer trabajo','Se acreditaron $'||(item.bono_centavos/100.0)::text||' para descontar comisiones futuras. Consultá Códigos y bonos.',false) on conflict(usuario_id,clave) do nothing;
   n:=n+1;
  end if;
 end loop;
 return n;
end $$;
create function public.chamba_ref_reserve(p_user uuid,p_job uuid,p_amount bigint) returns void language plpgsql security invoker set search_path='' as $$
declare item record;remaining bigint:=p_amount;part bigint;
begin
 perform public.chamba_fin_lock();if remaining<0 or remaining>public.chamba_ref_available(p_user) then raise exception 'El crédito cambió. Revisá el pago nuevamente.';end if;
 if remaining=0 then return;end if;
 for item in select a.id,a.bono_centavos-coalesce((select sum(u.centavos) from public.referidos_usos u where u.atribucion_id=a.id and u.estado<>'revertido'),0) disponible
 from public.referidos_atribuciones a join public.referidos_invitaciones i on i.id=a.invitacion_id where i.usuario_id=p_user and a.acreditado_at is not null order by a.acreditado_at,a.id loop
  part:=least(remaining,item.disponible);if part>0 then insert into public.referidos_usos values(item.id,p_job,part,'reservado',clock_timestamp());remaining:=remaining-part;end if;exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Crédito insuficiente.';end if;
end $$;

alter function public.chamba_promo_quote(uuid,uuid,text) rename to chamba_promo_quote_before_referrals;
create function public.chamba_promo_quote(p_actor uuid,p_offer uuid,p_code text default '') returns jsonb language plpgsql security invoker set search_path='' as $$
declare q jsonb;c public.chamba_config;policy public.promociones_politica;provider uuid;credit bigint;budget bigint;
begin
 q:=public.chamba_promo_quote_before_referrals(p_actor,p_offer,p_code);select socio_id into provider from public.ofertas where id=p_offer;
 select * into c from public.chamba_config;select * into policy from public.promociones_politica;
 budget:=greatest(0,least(floor((q->>'bruto_centavos')::numeric*policy.porcentaje_habilitado_maximo/100)-(q->>'descuento_centavos')::bigint-(q->>'beneficio_profesional_centavos')::bigint,(q->>'comision_centavos')::bigint-(q->>'reserva_centavos')::bigint));
 credit:=least(public.chamba_ref_available(provider),budget);
 q:=(q-'revision')||jsonb_build_object('beneficio_codigo_profesional_centavos',(q->>'beneficio_profesional_centavos')::bigint,'credito_referidos_centavos',credit,'beneficio_profesional_centavos',(q->>'beneficio_profesional_centavos')::bigint+credit,'comision_centavos',(q->>'comision_centavos')::bigint-credit,'neto_profesional_centavos',(q->>'neto_profesional_centavos')::bigint+credit);
 return q||jsonb_build_object('revision',md5(q::text||to_jsonb(c)::text));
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
 insert into public.promociones_usos(promocion_id,usuario_id,pedido_id,rol,descuento) values((promo->>'promocion_profesional')::uuid,p.profesional_id,pid,'profesional',(promo->>'beneficio_codigo_profesional_centavos')::bigint);end if;
 perform public.chamba_ref_reserve(p.profesional_id,pid,(promo->>'credito_referidos_centavos')::bigint);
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


alter function public.chamba_settle(uuid,bigint,text,uuid,uuid) rename to chamba_settle_before_referrals;
create function public.chamba_settle(p_job uuid,p_client bigint,p_reason text,p_actor uuid default null,p_claim uuid default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 result:=public.chamba_settle_before_referrals(p_job,p_client,p_reason,p_actor,p_claim);
 if not coalesce((result->>'duplicate')::boolean,false) then
  update public.referidos_usos set estado=case when p_reason='sin_codigo' then 'revertido' else 'utilizado' end where pedido_id=p_job and estado='reservado';
  perform public.chamba_ref_award();
 end if;
 return result;
end $$;
alter function public.chamba_tick() rename to chamba_tick_before_referrals;
create function public.chamba_tick() returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;n integer;
begin
 result:=public.chamba_tick_before_referrals();n:=public.chamba_ref_award();return result||jsonb_build_object('referidos_acreditados',n);
end $$;
create function public.chamba_ref_me(p_actor uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.usuarios where id=p_actor and tipo='socio' and estado in ('pendiente','aprobado') and email_verificado) then raise exception 'Disponible para cuentas profesionales.';end if;
 return jsonb_build_object('disponible_centavos',public.chamba_ref_available(p_actor),
 'reservado_centavos',(select coalesce(sum(u.centavos),0) from public.referidos_usos u join public.referidos_atribuciones a on a.id=u.atribucion_id join public.referidos_invitaciones i on i.id=a.invitacion_id where i.usuario_id=p_actor and u.estado='reservado'),
 'utilizado_centavos',(select coalesce(sum(u.centavos),0) from public.referidos_usos u join public.referidos_atribuciones a on a.id=u.atribucion_id join public.referidos_invitaciones i on i.id=a.invitacion_id where i.usuario_id=p_actor and u.estado='utilizado'),
 'invitaciones',coalesce((select jsonb_agg(jsonb_build_object('codigo',i.codigo,'mensaje',c.mensaje,'bono_centavos',r.bono_centavos,'max_referidos',r.max_por_persona,'inicio',c.inicio,'fin',c.fin,'estado',c.estado,
 'inscriptos',(select count(*) from public.referidos_atribuciones a where a.invitacion_id=i.id),'acreditados',(select count(*) from public.referidos_atribuciones a where a.invitacion_id=i.id and a.acreditado_at is not null)) order by c.created_at desc)
 from public.referidos_invitaciones i join public.promociones c on c.id=i.promocion_id join public.referidos_config r on r.promocion_id=c.id where i.usuario_id=p_actor),'[]'));
end $$;
revoke all on function public.chamba_campaign_manage(uuid,text,uuid,jsonb),public.chamba_campaign_valid(uuid,uuid,text),public.chamba_campaign_list(uuid),public.chamba_ref_identity(jsonb),public.chamba_register(jsonb,jsonb),public.chamba_ref_available(uuid),public.chamba_ref_award(),public.chamba_ref_reserve(uuid,uuid,bigint),public.chamba_promo_quote(uuid,uuid,text),public.chamba_settle(uuid,bigint,text,uuid,uuid),public.chamba_tick(),public.chamba_ref_me(uuid) from public,anon,authenticated;
grant execute on function public.chamba_campaign_manage(uuid,text,uuid,jsonb),public.chamba_campaign_valid(uuid,uuid,text),public.chamba_campaign_list(uuid),public.chamba_ref_identity(jsonb),public.chamba_register(jsonb,jsonb),public.chamba_ref_available(uuid),public.chamba_ref_award(),public.chamba_ref_reserve(uuid,uuid,bigint),public.chamba_promo_quote(uuid,uuid,text),public.chamba_settle(uuid,bigint,text,uuid,uuid),public.chamba_tick(),public.chamba_ref_me(uuid) to service_role;
commit;
