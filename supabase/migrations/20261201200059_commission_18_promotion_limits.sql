begin;
select public.chamba_fin_lock();
-- Existing custody snapshots, balances and paid jobs retain their original terms.
update public.chamba_config set comision_bps=1800 where id=true;
alter table public.chamba_config alter column comision_bps set default 1800;
update public.ofertas o set
 comision=greatest(round(o.precio_ofertado*c.comision_bps/10000,2),c.minimo_centavos/100.0),
 precio_neto=o.precio_ofertado-greatest(round(o.precio_ofertado*c.comision_bps/10000,2),c.minimo_centavos/100.0)
from public.pedidos p,public.chamba_config c
where o.pedido_id=p.id and p.estado='nuevo' and coalesce(p.estado_pago,'sin_pagar') in ('sin_pagar','pendiente')
 and o.estado in ('pendiente','negociando') and not exists(select 1 from public.custodias e where e.pedido_id=p.id);

-- Discount percentages refer to the gross job price, not to the commission.
-- The catalog may later allow 1..100, but spending cash is explicitly disabled.
create table public.promociones_politica (
 id boolean primary key default true check(id),
 porcentaje_catalogo_maximo integer not null default 100 check(porcentaje_catalogo_maximo=100),
 porcentaje_habilitado_maximo integer not null default 13 check(porcentaje_habilitado_maximo between 1 and 13),
 reserva_procesador_bps integer not null default 500 check(reserva_procesador_bps>=500),
 permitir_fondos_propios boolean not null default false check(permitir_fondos_propios=false),
 credito_retirable boolean not null default false check(credito_retirable=false)
);

insert into public.promociones_politica(id) values(true);
alter table public.promociones_politica enable row level security;
revoke all on public.promociones_politica from public,anon,authenticated;
grant select on public.promociones_politica to service_role;
create function public.chamba_promo_preview(p_total bigint,p_porcentaje integer,p_credito bigint default 0) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.chamba_config;policy public.promociones_politica;fee bigint;reserve bigint;budget bigint;discount bigint;credit bigint;
begin
 select * into c from public.chamba_config;select * into policy from public.promociones_politica;
 if p_total is null or p_total<=c.minimo_centavos or p_total>10000000000 then raise exception 'Importe inválido.';end if;
 if p_porcentaje is null or p_porcentaje<1 or p_porcentaje>policy.porcentaje_habilitado_maximo then raise exception 'Solo se permiten descuentos del 1%% al 13%%. El uso de fondos propios está bloqueado.';end if;
 if p_credito is null or p_credito<0 or p_credito>10000000000 then raise exception 'Crédito inválido.';end if;
 fee:=greatest(round(p_total::numeric*c.comision_bps/10000),c.minimo_centavos);
 reserve:=ceil(p_total::numeric*policy.reserva_procesador_bps/10000);
 budget:=greatest(0,least(floor(p_total::numeric*policy.porcentaje_habilitado_maximo/100),fee-reserve));
 discount:=floor(p_total::numeric*p_porcentaje/100);
 if discount>budget then raise exception 'El descuento supera la comisión disponible.';end if;
 credit:=least(p_credito,budget-discount);
 return jsonb_build_object('total_centavos',p_total,'comision_centavos',fee,'reserva_procesador_centavos',reserve,
 'descuento_cliente_centavos',discount,'credito_socio_aplicado_centavos',credit,'credito_socio_restante_centavos',p_credito-credit,
 'cliente_paga_centavos',p_total-discount,'socio_recibe_centavos',p_total-fee+credit,
 'chamba_disponible_centavos',fee-reserve-discount-credit,'fondos_propios_centavos',0,'simulacion',true);
end $$;
revoke all on function public.chamba_promo_preview(bigint,integer,bigint) from public,anon,authenticated;
grant execute on function public.chamba_promo_preview(bigint,integer,bigint) to service_role;
commit;
