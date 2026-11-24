-- Additive: optional private fiscal document and per-specialty licensing.
alter table public.usuarios add column especialidades_detalle jsonb;
alter table public.usuarios add column documento_fiscal_path text;
alter table public.usuarios add constraint usuarios_especialidades_detalle_shape check (
 especialidades_detalle is null or (tipo='socio' and empresa is null and jsonb_typeof(especialidades_detalle)='array')
);
create or replace function public.chamba_register(p_user jsonb,p_locations jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid; x jsonb;
begin
 uid:=(p_user->>'id')::uuid;
 insert into public.usuarios(id,nombre,email,telefono,tipo,especialidad,dni,experiencia,matricula,matricula_organismo,mensaje_solicitud,password_hash,estado,email_verificado,nombre_usuario,nombre_usuario_actualizado_at,dni_foto_path,foto_perfil_path,empresa,especialidades_detalle,documento_fiscal_path)
 values(uid,p_user->>'nombre',p_user->>'email',p_user->>'telefono',p_user->>'tipo',p_user->>'especialidad',p_user->>'dni',p_user->>'experiencia',p_user->>'matricula',p_user->>'matricula_organismo',p_user->>'mensaje_solicitud',p_user->>'password_hash',p_user->>'estado',false,p_user->>'nombre_usuario',now(),p_user->>'dni_foto_path',p_user->>'foto_perfil_path',nullif(p_user->'empresa','null'::jsonb),nullif(p_user->'especialidades_detalle','null'::jsonb),p_user->>'documento_fiscal_path');
 for x in select value from jsonb_array_elements(p_locations) loop
 insert into public.ubicaciones(usuario_id,etiqueta,direccion,lat,lng,zona,tipo,predeterminada) values(uid,x->>'etiqueta',x->>'direccion',(x->>'lat')::numeric,(x->>'lng')::numeric,x->>'zona',x->>'tipo',(x->>'predeterminada')::boolean);
 end loop;
 return jsonb_build_object('id',uid);
end $$;
revoke all on function public.chamba_register(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.chamba_register(jsonb,jsonb) to service_role;
