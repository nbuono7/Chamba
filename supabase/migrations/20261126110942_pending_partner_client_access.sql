-- Pending professionals may act as customers; professional actions still require approval.
-- CREATE OR REPLACE preserves existing service-role-only function privileges.
begin;
create or replace function public.chamba_job_action_legacy(p_actor uuid,p_action text,p_id uuid,p_data jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare u public.usuarios; p public.pedidos; o public.ofertas; v numeric; c numeric; n numeric; pid uuid; code text; rating public.calificaciones;
begin
 select * into u from public.usuarios where id=p_actor;
 if u.id is null or (u.estado is distinct from 'aprobado' and not (u.tipo='socio' and u.estado='pendiente')) or u.email_verificado is distinct from true then raise exception 'Cuenta no habilitada.'; end if;
 if p_action in ('counter','partner_agree','accept','reject') then
 select pedido_id into pid from public.ofertas where id=p_id;
 else pid:=p_id; end if;
 select * into p from public.pedidos where id=pid for update;
 if p.id is null then raise exception 'Pedido no encontrado.'; end if;
 if exists(select 1 from public.usuarios where id=p_actor and estado='pendiente') and (p.usuario_id is distinct from p_actor or p_action not in ('accept','counter','cancel','restart','archive','rate')) then raise exception 'Tu cuenta profesional está en revisión. Solo podés contratar servicios.';end if;
 if p_action in ('counter','partner_agree','accept','reject') then
 select * into o from public.ofertas where id=p_id for update;
 if o.id is null then raise exception 'Oferta no encontrada.'; end if;
 end if;

 if p_action='offer' then
 if u.tipo<>'socio' or p.usuario_id=p_actor or p.estado is distinct from 'nuevo' then raise exception 'No podés ofertar en este trabajo.'; end if;
 if not exists(select 1 from public.especialidades where nombre=p.servicio and activa) then raise exception 'Servicio no disponible.'; end if;
 if not p.servicio=any(regexp_split_to_array(coalesce(u.especialidad,''),'\s*,\s*')) then raise exception 'Este trabajo no corresponde a tus especialidades.'; end if;
 if exists(select 1 from public.relaciones_socio where cliente_id=p.usuario_id and socio_id=p_actor and tipo='bloqueado') then raise exception 'Trabajo no disponible.'; end if;
 if p.socio_preferido_id is not null and p.socio_preferido_id<>p_actor then raise exception 'Trabajo no disponible.'; end if;
 if p.socio_preferido_id is null and not exists(
 select 1 from public.ubicaciones x where x.usuario_id=p_actor and x.predeterminada and x.lat is not null and p.lat is not null
 and 6371*2*asin(sqrt(least(1,power(sin(radians((p.lat-x.lat)::double precision)/2),2)+cos(radians(x.lat::double precision))*cos(radians(p.lat::double precision))*power(sin(radians((p.lng-x.lng)::double precision)/2),2))))<=15
 ) then raise exception 'Trabajo fuera de tu zona.'; end if;
 v:=(p_data->>'precio')::numeric;
 if v is null or v<=1000 or v<>trunc(v) or v>100000000 or v::text in ('NaN','Infinity','-Infinity') then raise exception 'El precio debe superar $1.000 y ser válido.'; end if;
 if exists(select 1 from public.ofertas where pedido_id=p.id and socio_id=u.id and estado='pendiente' and precio_ofertado=v and ultima_oferta_de='socio') then
 select * into o from public.ofertas where pedido_id=p.id and socio_id=u.id;return to_jsonb(o)||jsonb_build_object('duplicate',true);end if;
 v:=round(v); c:=greatest(round(v*0.13),1000); n:=v-c;
 insert into public.ofertas(pedido_id,socio_id,socio_nombre,especialidad,precio_ofertado,precio_neto,comision,estado,ultima_oferta_de)
 values(p.id,u.id,u.nombre,p.servicio,v,n,c,'pendiente','socio') on conflict(pedido_id,socio_id)
 do update set precio_ofertado=v,precio_neto=n,comision=c,estado='pendiente',ultima_oferta_de='socio' returning * into o;
 return to_jsonb(o);
 end if;

 if p_action='counter' then
 if p.estado is distinct from 'nuevo' or coalesce(o.estado,'') not in ('pendiente','negociando') or (p_actor is distinct from p.usuario_id and p_actor is distinct from o.socio_id) then raise exception 'No podés negociar esta oferta.'; end if;
 v:=(p_data->>'precio')::numeric;
 if v is null or v<=1000 or v<>trunc(v) or v>100000000 or v::text in ('NaN','Infinity','-Infinity') then raise exception 'El precio debe superar $1.000 y ser válido.'; end if;
 if o.precio_ofertado=v and o.ultima_oferta_de=(case when p_actor=o.socio_id then 'socio' else 'cliente' end) then return to_jsonb(o)||jsonb_build_object('duplicate',true);end if;
 v:=round(v);c:=greatest(round(v*0.13),1000);
 update public.ofertas set precio_ofertado=v,precio_neto=v-c,comision=c,estado='negociando',ultima_oferta_de=case when p_actor=o.socio_id then 'socio' else 'cliente' end where id=o.id returning * into o;
 return to_jsonb(o);
 end if;

 if p_action='partner_agree' then
 if p_actor is distinct from o.socio_id or p.estado is distinct from 'nuevo' or coalesce(o.estado,'') not in ('negociando','pendiente') then raise exception 'No podés aceptar esta propuesta.'; end if;
 if o.estado='pendiente' and o.ultima_oferta_de='socio' then return jsonb_build_object('ok',true,'duplicate',true);end if;
 update public.ofertas set estado='pendiente',ultima_oferta_de='socio' where id=o.id;
 return jsonb_build_object('ok',true,'mensaje','Precio aceptado. El cliente debe confirmar el trabajo.');
 end if;

 if p_action='accept' then
 if p_actor is distinct from p.usuario_id then raise exception 'Solo el cliente puede confirmar el trabajo.'; end if;
 if o.estado='aceptada' and p.profesional_id=o.socio_id and p.estado='en_proceso' then return jsonb_build_object('ok',true,'codigo',p.codigo_verificacion); end if;
 if p.estado is distinct from 'nuevo' or coalesce(o.estado,'') not in ('pendiente','negociando') or o.ultima_oferta_de is distinct from 'socio' then raise exception 'El socio debe aceptar primero la última propuesta.'; end if;
 if not exists(select 1 from public.usuarios where id=o.socio_id and tipo='socio' and estado='aprobado') then raise exception 'Socio no habilitado.'; end if;
 if o.precio_neto<=0 then raise exception 'Pedile al socio una oferta con un importe válido.'; end if;
 code:=p_data->>'codigo'; if code !~ '^[0-9]{4}$' or code is null then raise exception 'Código inválido.'; end if;
 update public.pedidos set profesional_id=o.socio_id,estado='en_proceso',estado_pago='pagado',precio_cliente=o.precio_ofertado,precio_socio=o.precio_neto,comision=o.comision,
 codigo_verificacion=code,intentos_codigo=0,codigo_usado=false,dinero_liberado=false,chat_habilitado=true,mensaje_email_enviado=false,revision=revision+1 where id=p.id returning * into p;
 update public.usuarios set saldo_bloqueado=coalesce(saldo_bloqueado,0)+o.precio_neto where id=o.socio_id;
 insert into public.movimientos_simulados(pedido_id,socio_id,revision,tipo,monto) values(p.id,o.socio_id,p.revision,'bloqueo',o.precio_neto);
 update public.ofertas set estado=case when id=o.id then 'aceptada' else 'rechazada' end where pedido_id=p.id;
 return jsonb_build_object('ok',true,'codigo',code);
 end if;

 if p_action='finish' then
 if p_actor is distinct from p.profesional_id then raise exception 'Solo el socio asignado puede ingresar el código.'; end if;
 if p.codigo_usado and p.estado='completado' then return jsonb_build_object('ok',true,'mensaje','El trabajo ya estaba finalizado.'); end if;
 if p.estado is distinct from 'en_proceso' or p.estado_pago is distinct from 'pagado' then raise exception 'El trabajo no está habilitado para finalizar.'; end if;
 if p.intentos_codigo>=4 then raise exception 'Límite de intentos alcanzado. Contactá a ChamBA.'; end if;
 if p.codigo_verificacion is null or p.codigo_verificacion is distinct from p_data->>'codigo' then
 update public.pedidos set intentos_codigo=coalesce(intentos_codigo,0)+1 where id=p.id;
 return jsonb_build_object('error','Código incorrecto. Revisalo con el cliente.');
 end if;
 update public.pedidos set codigo_usado=true,estado='completado',dinero_liberado=true,estado_pago='liberado',mensaje_email_enviado=false where id=p.id;
 update public.usuarios set saldo_disponible=coalesce(saldo_disponible,0)+p.precio_socio,saldo_bloqueado=greatest(0,coalesce(saldo_bloqueado,0)-p.precio_socio),trabajos_completados=coalesce(trabajos_completados,0)+1 where id=p_actor;
 insert into public.movimientos_simulados(pedido_id,socio_id,revision,tipo,monto) values(p.id,p_actor,p.revision,'liberacion',p.precio_socio);
 return jsonb_build_object('ok',true,'mensaje','¡Trabajo confirmado! Se actualizó tu saldo simulado.');
 end if;

 if p_action='reject' then
 if p_actor is distinct from o.socio_id then raise exception 'No podés rechazar esta oferta.'; end if;
 if o.estado='rechazada' then return jsonb_build_object('ok',true); end if;
 if p.estado is distinct from 'nuevo' then raise exception 'Reportá un problema para cancelar un trabajo ya confirmado.'; end if;
 update public.ofertas set estado='rechazada' where id=o.id;
 update public.usuarios set penalizacion_reputacion=penalizacion_reputacion+0.2,promedio_estrellas=greatest(1,coalesce(nullif(promedio_estrellas,0),5)-0.2) where id=p_actor;
 return jsonb_build_object('ok',true);
 end if;

 if p_action in ('restart','cancel','archive','admin_cancel') then
 if p_action='admin_cancel' then if u.tipo<>'admin' then raise exception 'No autorizado.'; end if;
 elsif p_actor is distinct from p.usuario_id then raise exception 'Solo el cliente puede modificar su solicitud.'; end if;
 if p_action='archive' then
 if p.estado is distinct from 'cancelado' then raise exception 'Solo podés ocultar solicitudes canceladas.'; end if;
 update public.pedidos set oculto_cliente=true where id=p.id; return jsonb_build_object('ok',true);
 end if;
 if p.estado='completado' then raise exception 'Un trabajo terminado se gestiona mediante un reporte.'; end if;
 if p_action='cancel' and p.estado is distinct from 'nuevo' then raise exception 'Reportá un problema para cancelar un trabajo confirmado.'; end if;
 if p.estado_pago='pagado' and p.profesional_id is not null then
 update public.usuarios set saldo_bloqueado=greatest(0,coalesce(saldo_bloqueado,0)-p.precio_socio) where id=p.profesional_id;
 insert into public.movimientos_simulados(pedido_id,socio_id,revision,tipo,monto) values(p.id,p.profesional_id,p.revision,'anulacion',p.precio_socio) on conflict do nothing;
 end if;
 update public.pedidos set estado=case when p_action='restart' then 'nuevo' else 'cancelado' end,estado_pago='sin_pagar',profesional_id=null,
 precio_cliente=0,precio_socio=0,comision=0,codigo_verificacion=null,intentos_codigo=0,codigo_usado=false,dinero_liberado=false,chat_habilitado=false,mensaje_email_enviado=false,socio_preferido_id=null where id=p.id;
 update public.ofertas set estado='rechazada' where pedido_id=p.id;
 return jsonb_build_object('ok',true);
 end if;

 if p_action='rate' then
 if p_actor is distinct from p.usuario_id or p.estado is distinct from 'completado' or p.profesional_id is null then raise exception 'Solo podés calificar tu trabajo terminado.'; end if;
 v:=(p_data->>'estrellas')::numeric; if v is null or v<1 or v>5 or v<>trunc(v) or v::text in ('NaN','Infinity','-Infinity') then raise exception 'Elegí de 1 a 5 estrellas.'; end if;
 perform 1 from public.usuarios where id=p.profesional_id for update;
 insert into public.calificaciones(pedido_id,socio_id,cliente_id,estrellas,comentario) values(p.id,p.profesional_id,p_actor,v,left(p_data->>'comentario',2000)) on conflict(pedido_id) do nothing returning * into rating;
 update public.pedidos set calificado=true where id=p.id;
 update public.usuarios set promedio_estrellas=greatest(1,round((select avg(estrellas) from public.calificaciones where socio_id=p.profesional_id)-penalizacion_reputacion,1)),total_calificaciones=(select count(*) from public.calificaciones where socio_id=p.profesional_id),trabajos_completados=(select count(*) from public.pedidos where profesional_id=p.profesional_id and estado='completado') where id=p.profesional_id;
 return jsonb_build_object('ok',true);
 end if;
 raise exception 'Acción desconocida.';
end $$;

create or replace function public.chamba_job_action(p_actor uuid,p_action text,p_id uuid,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.pedidos; e public.custodias; cfg public.chamba_config; result jsonb; pid uuid; t timestamptz; fee bigint; total bigint;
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
 result:=public.chamba_job_action_legacy(p_actor,p_action,p_id,p_data);
 select * into p from public.pedidos where id=pid;
 total:=round(p.precio_cliente*100);fee:=greatest(round(total::numeric*cfg.comision_bps/10000),cfg.minimo_centavos);
 if fee>=total then raise exception 'El importe debe superar la comisión mínima.';end if;
 update public.usuarios set saldo_bloqueado=saldo_bloqueado-p.precio_socio+(total-fee)/100.0 where id=p.profesional_id;
 update public.pedidos set comision=fee/100.0,precio_socio=(total-fee)/100.0 where id=pid;
 insert into public.custodias(pedido_id,cliente_id,socio_id,total,comision,estado,pagado_at,codigo_hasta,configuracion,aviso_aceptado_at)
 values(pid,p.usuario_id,p.profesional_id,total,fee,'pendiente_codigo',t,t+make_interval(days=>cfg.codigo_dias),to_jsonb(cfg),t);
 perform public.chamba_post(pid||':pago','externo_simulado','custodia:'||pid,total,pid,p.usuario_id,p_actor,'pago',jsonb_build_object('estado_nuevo','pendiente_codigo','aviso_version','custodia-v2'));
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

create or replace function public.chamba_send_message(p_actor uuid,p_job uuid,p_retry uuid,p_content text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare p public.pedidos;u public.usuarios;m public.mensajes;r text;
begin
 select * into p from public.pedidos where id=p_job for update;
 select * into u from public.usuarios where id=p_actor;
 if p.id is null or (u.estado is distinct from 'aprobado' and not (u.tipo='socio' and u.estado='pendiente' and p.usuario_id=p_actor)) or u.email_verificado is distinct from true
 or p.chat_habilitado is distinct from true or (p_actor is distinct from p.usuario_id and p_actor is distinct from p.profesional_id) then raise exception 'No sos parte de una conversación habilitada.';end if;
 if p_retry is null or length(trim(coalesce(p_content,''))) not between 1 and 4000 then raise exception 'Mensaje inválido.';end if;
 select * into m from public.mensajes where pedido_id=p.id and revision=p.revision and autor_id=p_actor and client_message_id=p_retry;
 if m.id is not null then return jsonb_build_object('message',to_jsonb(m),'job',to_jsonb(p)-'codigo_verificacion','duplicate',true);end if;
 r:=case when p_actor=p.profesional_id then 'socio' else 'cliente' end;
 insert into public.mensajes(pedido_id,autor,autor_id,rol,contenido,revision,client_message_id)
 values(p.id,u.nombre,p_actor,r,trim(p_content),p.revision,p_retry) returning * into m;
 return jsonb_build_object('message',to_jsonb(m),'job',to_jsonb(p)-'codigo_verificacion','duplicate',false);
end $$;

create or replace function public.chamba_claim(p_actor uuid,p_action text,p_id uuid default null,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.usuarios;r public.reclamos;e public.custodias;p public.pedidos;cfg public.chamba_config;t timestamptz;other uuid;rid uuid;typ text;v bigint;result jsonb;x jsonb;
begin
 perform public.chamba_fin_lock();t:=clock_timestamp();select * into cfg from public.chamba_config;
 select * into u from public.usuarios where id=p_actor;
 if u.id is null or not u.email_verificado or (u.estado not in ('aprobado','baja','suspendido') and not (u.tipo='socio' and u.estado='pendiente')) then raise exception 'Cuenta no habilitada.';end if;
 if p_action='create' then
 select * into r from public.reclamos where creado_por=p_actor and request_id=(p_data->>'request_id')::uuid;
 if r.id is not null then return to_jsonb(r);end if;
 typ:=p_data->>'tipo';
 select * into p from public.pedidos where id=(p_data->>'pedido_id')::uuid for update;
 if p.id is null or (p_actor is distinct from p.usuario_id and p_actor is distinct from p.profesional_id) then raise exception 'Elegí un trabajo en el que participaste.';end if;
 other:=case when p_actor=p.usuario_id then p.profesional_id else p.usuario_id end;
 if other is null then raise exception 'El trabajo todavía no tiene otra parte asignada.';end if;
 select * into e from public.custodias where pedido_id=p.id for update;
 if typ='dinero' then
 if p_actor is distinct from p.usuario_id or e.estado is distinct from 'retenido' or t>=e.reclamo_hasta then raise exception 'Solo el Cliente puede reclamar dinero durante las 48 horas posteriores al código.';end if;
 if exists(select 1 from public.reclamos where pedido_id=p.id and tipo='dinero') then raise exception 'Este trabajo ya tiene un reclamo de dinero.';end if;
 elsif typ='conducta' then
 if p_data->>'categoria' not in ('amenazas','acoso','fraude','incumplimiento','otro') then raise exception 'Elegí una categoría de conducta.';end if;
 else raise exception 'Tipo de reclamo inválido.';end if;
 insert into public.reclamos(pedido_id,creado_por,contra_id,tipo,categoria,descripcion,descargo_hasta,request_id)
 values(p.id,p_actor,other,typ,coalesce(p_data->>'categoria','trabajo'),p_data->>'descripcion',t+make_interval(hours=>cfg.descargo_horas),(p_data->>'request_id')::uuid) returning * into r;
 if typ='dinero' then update public.custodias set estado='en_disputa' where pedido_id=p.id;end if;
 perform public.chamba_notify(array[p_actor,other]||public.chamba_admins(),r.id||':creado','Nuevo reclamo','Se abrió un reclamo. La otra parte puede presentar su descargo hasta '||r.descargo_hasta||'. Los reclamos de dinero quedan congelados hasta una resolución administrativa.',p.id,r.id);
 if (select count(*) from public.reclamos where creado_por=p_actor and created_at>=t-make_interval(days=>cfg.frecuentes_dias))>=cfg.frecuentes_cantidad then
 perform public.chamba_notify(public.chamba_admins(),r.id||':frecuente','Reclamos frecuentes','Esta cuenta alcanzó el umbral configurado. Revisá el historial; no se aplica ninguna sanción automática.',p.id,r.id);end if;
 else
 select pedido_id into rid from public.reclamos where id=p_id;
 perform 1 from public.pedidos where id=rid for update;
 select * into r from public.reclamos where id=p_id for update;
 if r.id is null then raise exception 'Reclamo no encontrado.';end if;
 if p_action='respond' then
 if p_actor is distinct from r.contra_id then raise exception 'Solo la otra parte puede presentar este descargo.';end if;
 if r.descargo_at is not null then return to_jsonb(r);end if;
 if r.estado='finalizado' or t>=r.descargo_hasta then raise exception 'El plazo del descargo terminó. Contactá a administración.';end if;
 if length(trim(coalesce(p_data->>'descripcion',''))) not between 1 and 6000 then raise exception 'Escribí tu descargo.';end if;
 update public.reclamos set descargo=p_data->>'descripcion',descargo_at=t where id=p_id returning * into r;
 perform public.chamba_notify(array[r.creado_por]||public.chamba_admins(),r.id||':descargo','Descargo recibido','Se agregó el descargo al legajo del reclamo.',r.pedido_id,r.id);
 else
 if u.tipo<>'admin' or u.estado<>'aprobado' then raise exception 'Solo administración puede gestionar el reclamo.';end if;
 if r.estado='finalizado' then return to_jsonb(r);end if;
 if p_action='take' then
 if r.estado='en_proceso' then return to_jsonb(r);end if;
 update public.reclamos set estado='en_proceso',tomado_por=p_actor,tomado_at=t where id=p_id returning * into r;
 perform public.chamba_notify(array[r.creado_por,r.contra_id],r.id||':tomado','Reclamo en proceso','Administración está revisando el legajo.',r.pedido_id,r.id);
 elsif p_action='resolve' then
 if length(trim(coalesce(p_data->>'motivo',''))) not between 1 and 6000 then raise exception 'Explicá el motivo de la resolución.';end if;
 if r.tipo='dinero' then
 select * into e from public.custodias where pedido_id=r.pedido_id for update;
 if e.estado is distinct from 'en_disputa' then raise exception 'La custodia no está en disputa.';end if;
 if (p_data->>'cliente_centavos') !~ '^[0-9]+$' then raise exception 'Indicá el importe bruto del Cliente en centavos enteros.';end if;
 v:=(p_data->>'cliente_centavos')::bigint;
 result:=public.chamba_settle(r.pedido_id,v,'resolucion_admin',p_actor,r.id);
 update public.reclamos set cliente_bruto=v,socio_bruto=e.total-v,comision_cliente=(result->>'comision_cliente')::bigint,comision_socio=(result->>'comision_socio')::bigint where id=r.id;
 end if;
 update public.reclamos set estado='finalizado',resolucion=p_data->>'motivo',resuelta_at=t where id=r.id returning * into r;
 perform public.chamba_notify(array[r.creado_por,r.contra_id],r.id||':resuelto','Reclamo finalizado','La resolución administrativa está disponible en tu legajo.',r.pedido_id,r.id);
 elsif p_action='extend' then
 if (p_data->>'horas') !~ '^[0-9]+$' or (p_data->>'horas')::int not between 1 and 720 or length(trim(coalesce(p_data->>'motivo','')))=0 then raise exception 'Indicá horas (1 a 720) y motivo.';end if;
 update public.reclamos set descargo_hasta=t+make_interval(hours=>(p_data->>'horas')::int) where id=r.id returning * into r;
 perform public.chamba_notify(array[r.contra_id],r.id||':prorroga:'||t,'Plazo de descargo ampliado','Podés presentar tu descargo hasta '||r.descargo_hasta||'.',r.pedido_id,r.id);
 else raise exception 'Acción desconocida.';end if;
 end if;
 end if;
 if p_action in ('create','respond') then
 if jsonb_typeof(coalesce(p_data->'adjuntos','[]'))<>'array' or jsonb_array_length(coalesce(p_data->'adjuntos','[]'))>5 then raise exception 'Máximo 5 adjuntos.';end if;
 for x in select value from jsonb_array_elements(coalesce(p_data->'adjuntos','[]')) loop
 if left(x->>'path',length('reclamos/'||p_actor||'/')) is distinct from 'reclamos/'||p_actor||'/' then raise exception 'Adjunto inválido.';end if;
 insert into public.reclamo_adjuntos(reclamo_id,autor_id,path,nombre,mime) values(r.id,p_actor,x->>'path',left(x->>'nombre',200),x->>'mime');
 end loop;
 end if;
 insert into public.auditoria(actor_id,accion,pedido_id,reclamo_id,datos) values(p_actor,'reclamo_'||p_action,r.pedido_id,r.id,jsonb_build_object('estado',r.estado,'motivo',p_data->>'motivo'));
 return to_jsonb(r);
end $$;

create or replace function public.chamba_withdraw(p_actor uuid,p_data jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.usuarios;l public.saldo_lotes;amount bigint;available bigint;remaining bigint;part bigint;k text;account text;reason text;dest text;
begin
 perform public.chamba_fin_lock();select * into u from public.usuarios where id=p_actor for update;
 if u.id is null or not u.email_verificado or (u.estado not in ('aprobado','suspendido','baja') and not (u.tipo='socio' and u.estado='pendiente')) then raise exception 'No autorizado.';end if;
 k:='retiro:'||p_actor||':'||(p_data->>'request_id')::uuid;
 if exists(select 1 from public.libro_contable where clave=k) then return jsonb_build_object('ok',true,'duplicate',true);end if;
 if p_data->>'centavos' !~ '^[0-9]+$' then raise exception 'Importe inválido.';end if;
 amount:=(p_data->>'centavos')::bigint;reason:=trim(p_data->>'motivo');dest:=trim(p_data->>'destino');
 if amount is null or amount<=0 or length(coalesce(reason,'')) not between 1 and 2000 or length(coalesce(dest,'')) not between 1 and 300 then raise exception 'Completá importe, destino y motivo.';end if;
 if u.tipo='admin' and u.estado='aprobado' then
 account:='comisiones';select coalesce(sum(case when destino=account then centavos else -centavos end),0) into available from public.libro_contable where origen=account or destino=account;
 else
 perform public.chamba_expire_lots(p_actor);account:='disponible:'||p_actor;
 select coalesce(sum(restante),0) into available from public.saldo_lotes where titular_id=p_actor and no_reclamado_at is null;
 end if;
 if amount>available then raise exception 'Saldo disponible insuficiente.';end if;
 if account<>'comisiones' then
 remaining:=amount;
 for l in select * from public.saldo_lotes where titular_id=p_actor and restante>0 and no_reclamado_at is null order by vence_at nulls last,disponible_at,id for update loop
 part:=least(remaining,l.restante);update public.saldo_lotes set restante=restante-part where id=l.id;remaining:=remaining-part;exit when remaining=0;
 end loop;
 update public.usuarios set saldo_disponible=greatest(0,coalesce(saldo_disponible,0)-amount/100.0) where id=p_actor;
 end if;
 perform public.chamba_post(k,account,'retirado_simulado',amount,null,p_actor,p_actor,'retiro_simulado',jsonb_build_object('destino',dest,'motivo',reason));
 insert into public.auditoria(actor_id,accion,datos) values(p_actor,'retiro_simulado',jsonb_build_object('centavos',amount,'cuenta',account,'destino',dest,'motivo',reason,'request_id',p_data->>'request_id'));
 perform public.chamba_notify(array[p_actor],k,'Retiro simulado registrado','El retiro quedó registrado. No se envió dinero real.');
 return jsonb_build_object('ok',true,'simulado',true);
end $$;
commit;
