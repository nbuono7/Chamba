# Prueba funcional web con ocho cuentas ficticias

Realizada el 03/12/2026 y 04/12/2026, hora argentina. Autorizada por el propietario.
No es una prueba de carga concurrente. Las sesiones se alternaron en el navegador.

## Escenario y resultados

- Tres electricistas, tres plomeros y dos clientes, ubicaciones ficticias cercanas en Mar del Plata.
- Cuentas previamente preparadas y aprobadas; no se probó registro, correo ni documentación real.
- Dos pedidos publicados mediante la web, visibles a los tres socios de su rubro, sin cruzar especialidades.
- Electricidad: ofertas 50.000, 48.000 y 46.000; contraoferta del cliente por 44.000 aceptada por Electricista 3. Pago simulado por 44.000, comisión 7.920, neto 36.080.
- Plomería: ofertas 40.000, 38.000 y 36.000. Plomero 3 editó a 35.000 antes de contratación; cliente aceptó. Pago simulado por 35.000, comisión 6.300, neto 28.700.
- Vista de precios competidores comprobada desde Electricista 2.
- Notificaciones de pedido, contraoferta, contratación y mensaje observadas; navegación desde campana al chat comprobada.
- Conversaciones con mensajes de ambas partes guardados. Códigos confirmados en web para ambos pedidos.
- Ambos pedidos completados, codigo_usado=true, chat_habilitado=false. Historial accesible sin campo de envío para ambos socios y Cliente 2.
- Cuatro ofertas perdedoras rechazadas; únicamente un socio asignado por pedido.
- Ambos fondos simulados quedan retenidos 48 horas: no se adelantó el plazo ni se probó una retirada real.

## Error encontrado y corregido

La base devuelve mensajes.created_at sin zona horaria. El cursor de paginación emitía ese valor pero su validación exigía una zona: la primera lectura funcionaba y los siguientes pedidos fallaban. Los mensajes se guardaban pero no aparecían al actualizar.

Corrección publicada en main 1a1c724c8156ffdf4e1d15861dbeec20dce2f1dd. Render confirmó live. Verificación posterior: mensaje nuevo apareció en el mismo chat sin recarga, y el segundo recorrido funcionó con la corrección activa. Check estático y 161 pruebas aprobadas. El runner emite avisos de MutationObserver al cerrar algunos documentos JSDOM, sin pruebas fallidas.

Se corrigió Contraofertrar y el texto que decía que el código desbloqueaba inmediatamente el pago. Se reemplaza Cobrado por Importe neto del trabajo para no confundir finalización con liberación efectiva.

## Evidencia y cierre

- Marcador QA-20261203-8.
- Electricidad: 15cf9a2c-f0dd-40ff-a61e-7b0bb42b38c3.
- Plomería: e8381945-4cd8-4511-8834-29e88a4cd18b.
- Ocho cuentas QA suspendidas, sin email verificado y sesiones revocadas. Auditoría qa_finalizada.
- Se preservan pedidos, mensajes y movimientos simulados; pueden aparecer en reportes administrativos. No son ingresos reales. No se borraron ni alteraron balances de usuarios ajenos a las pruebas.

## Límites y pendientes

No se verificó carga masiva simultánea, app nativa, entrega push en dispositivos, Resend, pagos reales, disputa administrativa ni vencimiento real de siete días/48 horas. El formulario de nuevo pedido del panel no mostró controles de fotos en la inspección inicial; requiere revisión específica (el hub sí mostró carga de fotos). La prueba no acredita que toda la plataforma esté libre de errores.
