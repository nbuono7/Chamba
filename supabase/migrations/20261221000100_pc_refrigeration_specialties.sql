-- Reviewed 21/12/2026. No blanket national license requirement asserted.
-- See docs/rubros-pc-refrigeracion.md for scope, exceptions and sources.
alter table public.especialidades add column if not exists nota_registro text;

insert into public.especialidades(nombre, activa, orden)
select v.nombre, true, v.orden from (values
 ('Técnico en PC', 11),
 ('Técnico en refrigeración/Aire acondicionado', 12)
) as v(nombre, orden)
where not exists (select 1 from public.especialidades e where e.nombre=v.nombre);

update public.especialidades set nota_registro =
 'Reparación y mantenimiento de PC. Las tareas profesionales reguladas requieren la habilitación correspondiente según la jurisdicción; el alta no la reemplaza.'
where nombre='Técnico en PC';
update public.especialidades set nota_registro =
 'Las instalaciones eléctricas, obras y tareas reguladas requieren las habilitaciones de tu jurisdicción. La capacitación en manejo seguro de refrigerantes debe corresponder al equipo y refrigerante utilizado.'
where nombre='Técnico en refrigeración/Aire acondicionado';
