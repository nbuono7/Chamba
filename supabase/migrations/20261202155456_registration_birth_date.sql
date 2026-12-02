begin;
alter table public.usuarios add column fecha_nacimiento date;
alter table public.usuarios add constraint usuarios_nacimiento check(fecha_nacimiento is null or (empresa is null and fecha_nacimiento>=date '1900-01-01'));
alter function public.chamba_register(jsonb,jsonb) rename to chamba_register_before_birth_date;
create function public.chamba_register(p_user jsonb,p_locations jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; dob date;
begin
 if nullif(p_user->'empresa','null'::jsonb) is null then
  if coalesce(p_user->>'fecha_nacimiento','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Ingresá tu fecha de nacimiento.';end if;
  dob:=(p_user->>'fecha_nacimiento')::date;
  if dob<date '1900-01-01' or dob>(clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'Fecha de nacimiento inválida.';end if;
 end if;
 result:=public.chamba_register_before_birth_date(p_user-'fecha_nacimiento',p_locations);
 update public.usuarios set fecha_nacimiento=dob where id=(result->>'id')::uuid;
 return result;
end $$;
revoke all on function public.chamba_register(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.chamba_register(jsonb,jsonb) to service_role;
commit;
