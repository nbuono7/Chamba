# Comisión y beneficios — reglas confirmadas 1/12/2026

Primera etapa implementada: comisión total del 18% (mínimo $1.000), límites privados en PostgreSQL y simulador de distribución para administración en Pagos y comisiones. El porcentaje de descuento se aplica al valor bruto del trabajo. El catálogo contempla 1–100%, pero únicamente se habilita 1–13%; 14–100% está bloqueado en selector, API y cálculo SQL. No existe una vía habilitada para financiar campañas con fondos propios.

El 5% es una reserva estimada solicitada por el dueño para el procesador de pagos; no es una tarifa verificada de Mercado Pago ni un cargo efectivamente pagado. Los pagos siguen simulados. La contabilidad actual registra la comisión total; el simulador separa la reserva, pero no registra un gasto ficticio ni transfiere dinero a un procesador.

El fondo conjunto de beneficios no supera el menor entre 13% del trabajo y comisión menos reserva. Se aplica primero el descuento del cliente; un crédito del socio solo puede usar el remanente. Los créditos no utilizados se mantienen para operaciones futuras. No pueden retirarse ni convertirse en saldo de billetera. El porcentaje de descuento se redondea hacia abajo al centavo y la reserva hacia arriba, evitando sobrepasar el límite por redondeo.

Ejemplo: trabajo $100.000, comisión $18.000, reserva $5.000. Con 13% de descuento, cliente paga $87.000, socio recibe $82.000 y quedan $5.000 para reserva, sin fondos propios ni comisión neta para ChamBA. No queda margen para aplicar además crédito de socio en esa operación.

La migración actualiza la configuración y el neto de ofertas todavía abiertas y no pagadas. No cambia custodias, pagos existentes, saldos ni movimientos históricos. Las resoluciones administrativas de trabajos anteriores siguen usando la comisión guardada al contratar.

## Siguientes etapas todavía no activadas

- Creación y lanzamiento de campañas con selección de destinatarios, edad (si existe dato), antigüedad, actividad, motivo privado, mensaje y vigencia; prefijos AA/BB/CC/CHA y autorizaciones por usuario/rol.
- Canje en el checkout web y móvil, reservas atómicas, uso único y reversión al cancelar o devolver. El simulador actual no canjea ni genera códigos.
- Registro de referido, acreditación idempotente del crédito tras aprobación y primer trabajo con pago liberado; libro separado de créditos, sin retiros. La política está definida; aún no se acreditan bonos.
- Pausa, reactivación, baja, métricas y envío opcional de novedades. El correo general continúa limitado por el remitente de pruebas de Resend.
- Portal privado separado de personas/documentos, trabajos y reclamos con exportación a Excel.
