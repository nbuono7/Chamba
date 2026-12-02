# Comisión y beneficios — reglas confirmadas 1/12/2026

Primera etapa implementada: comisión total del 18% (mínimo $1.000), límites privados en PostgreSQL y simulador de distribución para administración en Pagos y comisiones. El porcentaje de descuento se aplica al valor bruto del trabajo. El catálogo contempla 1–100%, pero únicamente se habilita 1–13%; 14–100% está bloqueado en selector, API y cálculo SQL. No existe una vía habilitada para financiar campañas con fondos propios.

El 5% es una reserva estimada solicitada por el dueño para el procesador de pagos; no es una tarifa verificada de Mercado Pago ni un cargo efectivamente pagado. Los pagos siguen simulados. La contabilidad actual registra la comisión total; el simulador separa la reserva, pero no registra un gasto ficticio ni transfiere dinero a un procesador.

El fondo conjunto de beneficios no supera el menor entre 13% del trabajo y comisión menos reserva. Se aplica primero el descuento del cliente; un crédito del socio solo puede usar el remanente. Los créditos no utilizados se mantienen para operaciones futuras. No pueden retirarse ni convertirse en saldo de billetera. El porcentaje de descuento se redondea hacia abajo al centavo y la reserva hacia arriba, evitando sobrepasar el límite por redondeo.

Ejemplo: trabajo $100.000, comisión $18.000, reserva $5.000. Con 13% de descuento, cliente paga $87.000, socio recibe $82.000 y quedan $5.000 para reserva, sin fondos propios ni comisión neta para ChamBA. No queda margen para aplicar además crédito de socio en esa operación.

La migración actualiza la configuración y el neto de ofertas todavía abiertas y no pagadas. No cambia custodias, pagos existentes, saldos ni movimientos históricos. Las resoluciones administrativas de trabajos anteriores siguen usando la comisión guardada al contratar.

## Campañas y canje — segunda etapa

Implementados en `/promociones` para administración, `/beneficios` en web y Perfil → Códigos y bonos en la app:
- Borrador con código único, mensaje público, motivo privado, destinatario, personas específicas, rangos de edad/antigüedad/pedidos creados/trabajos completados, porcentaje, mínimo inclusive y fechas.
- AA para clientes, BB para socios, CC para empresas y CHA para públicos combinados. El prefijo no concede acceso: se verifica la audiencia privada y el rol de uso en servidor.
- Audiencia consultable antes de lanzar y fijada al lanzamiento. Los rangos de edad excluyen cuentas sin fecha de nacimiento registrada y empresas. El registro ahora recopila fecha de nacimiento para nuevos Clientes y Socios; las cuentas anteriores sin ese dato quedan excluidas de los filtros por edad; no se infiere de DNI, nombre ni documentos.
- Lanzamiento explícito, pausa, reactivación antes de vencer y baja definitiva; las condiciones monetarias son inmutables después de crear la campaña. Para cambiarlas se crea otro borrador. No se crean campañas automáticamente durante un despliegue.
- Notificación optativa por campana/push al lanzar. No se manda correo con el remitente de pruebas actual. El aviso puede anunciar una campaña futura; el canje siempre valida inicio/fin.
- Un uso por persona/campaña. El código del cliente se aplica en el checkout; el profesional selecciona un beneficio para su próximo trabajo. Las campañas `cliente` requieren cuenta registrada como cliente; las profesionales no se pueden canjear en un pago como cliente. `todos` permite cualquiera de los roles, con un único uso por persona.
- Primero se aplica el descuento del cliente. El beneficio porcentual del profesional se aplica completo solo si entra en el margen restante; si no, no se consume y queda para otro trabajo. Este beneficio porcentual no es todavía el crédito fijo por referido.
- Reserva y pago en la misma transacción bajo el bloqueo financiero; índice único impide reutilizar una campaña en otro trabajo. Un reintento del mismo pago devuelve el resultado sin duplicar usos ni movimientos. El precio, condiciones y revisión de beneficio se verifican de nuevo al pagar.
- La custodia y el libro registran el importe efectivamente pagado y la comisión efectiva. El bruto original, descuentos y reserva estimada quedan en la configuración del trabajo. El neto del socio se conserva, o aumenta por su beneficio profesional.
- Si pasan siete días sin código se devuelve solo el importe pagado, sin monetizar el descuento, y se revierte el uso; volver a canjear sigue exigiendo campaña activa y vigente. Un reclamo liquidado consume el uso y reparte sobre el pago y comisión efectivos.
- KPIs: destinatarios, personas con uso reservado/utilizado, conversión a liquidación, bonificación liquidada, comisión efectiva y neto estimado tras la reserva. No equivalen a rentabilidad incremental causal. Si dos beneficios participan en el mismo trabajo, el ingreso aparece en ambas campañas y no se deben sumar como ingreso global.

Pendiente: campañas por email con remitente apto;  ampliaciones del registro privado (adjuntos de reclamos y filtros adicionales). Ninguno de esos pendientes debe presentarse como activo.

## Registros privados — 2/12/2026

Implementado `/registros-privados`: acceso del titular por ID de cuenta y rol administrativo vigente, con la verificación de sesión/MFA existente. Otros administradores reciben 403. Personas y documentos, trabajos y reclamos se consultan por separado, con fichas, páginas de 50 registros y fechas de creación en hora argentina. Exportación CSV UTF-8 con separador punto y coma para Excel, hasta 10.000 registros por descarga; por encima exige acotar fechas, sin truncar silenciosamente. Los textos se protegen contra fórmulas de hojas de cálculo.

Documentos de identidad, foto y constancia ARCA se abren a pedido mediante enlaces de 10 minutos. Las matrículas registradas aparecen en la ficha. No se incluyen archivos ni enlaces firmados en CSV. Consultas, exportaciones y apertura de documentos registran auditoría sin copiar los datos personales a ella. No hay cambios de saldos ni de cuentas.

Los trabajos distinguen pago efectivo en custodia, comisión acordada, comisión neta registrada en el libro, descuentos y reserva estimada. Se calcula el tiempo desde pago a código cuando ambas fechas existen. Los históricos sin custodia tienen campos vacíos; no se inventan pagos, tiempos ni cargos de Mercado Pago. En reclamos el importe de la custodia se identifica como tal: no representa un monto reclamado ingresado por el usuario, porque ese campo no existe actualmente.

Los listados/exportaciones reflejan datos operativos al consultar; no son una copia de seguridad ni una instantánea contable transaccional. Los documentos originales conservan los accesos de aprobación administrativos existentes; este nuevo portal es exclusivo del titular.

## Referidos — 2/12/2026

Administración puede crear una campaña de tipo bono por referido con la misma selección de destinatarios, filtros y vigencia. Solo Socios, Empresas o ambos. Monto fijo en pesos, máximo de 1 a 100 registros por destinatario. Primero se genera el borrador; lanzar, pausar, reactivar y dar de baja siguen siendo acciones explícitas. No se crea ni se lanza ninguna campaña con el despliegue. El porcentaje interno de la campaña no se canjea: las campañas de referidos están excluidas de los cupones.

Al lanzar se genera una invitación RF individual por destinatario. En web se puede seleccionar/copiar el enlace; en app se puede compartir. El enlace lleva al registro web con el código precargado. La app admite ingresarlo manualmente; no se promete apertura automática mediante universal links. Solo registros profesionales nuevos, con un DNI/CUIT que no corresponda a otra cuenta, pueden atribuirse al invitador. El código, cuota y vigencia se verifican dentro de la misma transacción que crea la cuenta. Cada nuevo profesional puede tener una sola atribución. El control documental sigue dependiendo de la aprobación administrativa.

La inscripción durante la vigencia fija el monto prometido: pausar, vencer o dar de baja impide nuevas atribuciones, pero respeta las ya existentes. El bono se acredita una sola vez cuando ambos profesionales están aprobados y verificados y el invitado completa su primer trabajo elegible, con código y fondos efectivamente liberados a su saldo simulado. Los trabajos contratados por el invitador no cuentan. Una devolución por falta de código no acredita bonos. La conciliación funciona al liquidar y en el cron existente; no acredita por completar solamente el registro.

El crédito tiene un registro separado del dinero. No se incrementa el saldo retirable al otorgarlo, no vence una vez ganado, y se aplica automáticamente en futuros trabajos. Prioridad: descuento del cliente, cupón porcentual del profesional, crédito fijo por referido. Entre los tres nunca se supera el margen del 13% ni se consume la reserva estimada del 5%. Los créditos se pueden usar parcialmente y el resto se conserva. La revisión del importe se valida de nuevo dentro del bloqueo financiero; un cambio obliga a revisar el pago. Cada trabajo reserva crédito una sola vez; al devolver por falta de código se restituye, y al liquidar se consume. Los trabajos pagados previamente conservan sus condiciones.

KPIs de referidos: registros atribuidos, bonos acreditados, crédito total otorgado y crédito utilizado al liquidar. El portal privado de trabajos también exporta el crédito aplicado separado del cupón porcentual. Las notificaciones por campana/push no incluyen documentación ni disparan correo con el remitente de pruebas. Faltan credenciales/build para probar push nativo en dispositivos reales.

## Fecha de nacimiento en el registro — 2/12/2026

Obligatoria en nuevos registros de Clientes y Socios, en web y app. Empresas no muestran ni envían el campo; el servidor y PostgreSQL descartan ese dato en registros empresariales. Se valida fecha calendario real, desde 1900 hasta el día actual en Argentina. No se agrega una restricción nueva de mayoría de edad. La columna guarda solo la fecha, no una edad que envejezca incorrectamente. Las campañas existentes calculan edad al evaluar audiencia y mantienen la audiencia congelada al lanzar.

Cuentas anteriores permanecen con NULL, sin inferir datos del DNI. La fecha está incluida en los registros privados y su CSV, no en el perfil público. La edición de fechas de cuentas existentes no forma parte de este cambio. Actualizar la app local para que los registros personales incluyan el nuevo campo.
