# Notificaciones push móviles

Implementación iOS/Android con Expo Notifications. En Perfil → Notificaciones del celular, cada persona puede activar o desactivar ese dispositivo. El permiso es opt-in. La campana sigue disponible sin push y en Expo Go.

## Estado y configuración pendiente

El código no equivale a una instalación firmada ni a una prueba en un iPhone. Falta vincular el proyecto Expo/EAS propio, definir identificadores de app y configurar APNs para iOS / FCM v1 para Android. No hay credenciales inventadas en el repositorio.

- Configurar `extra.eas.projectId` con el ID real (o `EXPO_PUBLIC_EAS_PROJECT_ID` durante el build).
- Crear una compilación propia con el plugin `expo-notifications`. Esta integración omite push en Expo Go y web.
- Configurar las credenciales siguiendo https://docs.expo.dev/push-notifications/push-notifications-setup/ . Para instalar la compilación de iOS en el iPhone se necesita la firma correspondiente de Apple.
- Si Expo Push Security está activada, configurar `EXPO_ACCESS_TOKEN` solamente en el backend. Nunca en variables `EXPO_PUBLIC_*`.
- Instalar, ingresar, activar desde Perfil y aceptar el permiso. Comprobar entrega con app abierta, en segundo plano y cerrada; tocar un aviso debe abrir la campana de la cuenta correcta.

## Backend

`POST /api/notificaciones/dispositivo` autentica usuario y sesión; el dispositivo se vincula a ambos. La cola descarta registros revocados, suspendidos, con versión de sesión anterior o transferidos a otra cuenta. Al cerrar sesión se revoca la sesión en servidor. Un envío ya aceptado por el proveedor puede llegar posteriormente: su texto no incluye nombres, direcciones ni contenido del chat y la app no abre avisos de otra cuenta.

`POST /api/internal/push` exige `CRON_SECRET` y procesa hasta 20 entregas con lease de cinco minutos. Usa Expo Push Service y consulta recibos a los 15 minutos. Reintenta hasta ocho intentos con espera; DeviceNotRegistered desactiva el registro de esa sesión. `entregado` indica recibo positivo del proveedor, no que la persona haya leído el aviso. Una respuesta perdida puede causar un duplicado (entrega al menos una vez).

La fuente es la campana existente: mensajes, nuevas ofertas y contraofertas, favoritos, pagos simulados, códigos, reclamos y saldo. No se envía un historial anterior a la activación del dispositivo; se consideran avisos nuevos, no leídos y de las últimas 24 horas. Los nuevos avisos de mensajes y ofertas no generan un correo por cada interacción. La cola push es independiente del correo: la restricción de Resend no la bloquea.

Las tablas y RPC son privadas para `service_role`; el cliente solo accede al endpoint autenticado. Se guardan tokens de dispositivo en tablas privadas, nunca en logs ni en respuestas de la campana.

## Operación

Aplicar la migración `20261201115238_mobile_push_delivery.sql`, publicar el backend y ejecutar `ops/activate-push.sql` una sola vez (es idempotente por nombre). Usa el secreto existente en Vault sin mostrarlo. Revisar `cron.job_run_details`, `push_entregas.estado` y `ultimo_error`. La aceptación HTTP del cron tampoco prueba entrega.

## Promociones

Las reglas confirmadas y el estado de implementación están en `docs/promociones.md`: comisión total 18%, reserva prevista 5%, descuento máximo habilitado 13% del trabajo y créditos no retirables. No hay campañas activadas ni se emitieron pagos reales.

## Compilación de prueba

`mobile/eas.json` incluye un perfil `preview` de distribución interna: APK para Android y dispositivo físico para iOS (no simulador). `production` queda separado para tiendas. Esto no vincula una cuenta, genera credenciales ni inicia una compilación. Antes de compilar se debe vincular el proyecto Expo real, confirmar sus identificadores, configurar APNs/FCM y registrar el iPhone para la distribución interna. No se necesita Resend para este circuito.

## Avisos cotidianos — 2/12/2026

- Nuevo pedido: «¡Hay un nuevo trabajo!» y «Alguien necesita un servicio de [especialidad]». Solo profesionales aprobados/verificados, del rubro y a hasta 15 km de su ubicación predeterminada. Pedidos dirigidos a un favorito: solo ese profesional, sin límite de distancia. Se respetan bloqueos y se excluye al propio solicitante. Empresas siguen las mismas reglas.
- Oferta o actualización: «¡Tenés una oferta en [especialidad]!» para el cliente. Contraoferta: aviso al profesional.
- Contratación: el aviso existente de pago al profesional pasa a «¡Tenés un trabajo pendiente!», sin agregar un segundo aviso por el mismo evento.
- Mensaje: «¡Tenés un mensaje sin leer!». No se incluye el texto de la conversación. Se conserva la clave única del mensaje, por lo que reintentar el envío no duplica el aviso.

Estos avisos usan campana y cola push, sin email. Las notificaciones antiguas no se reescriben ni se vuelve a anunciar un pedido anterior durante el despliegue. Un trabajo nuevo cancelado, contratado o que ya no sea visible para el profesional se descarta antes de enviar su push; los avisos ya leídos también se descartan antes del envío. Los recibos de envíos ya aceptados se siguen conciliando. El historial de la campana permanece.

El envío push toma exclusivamente las columnas privadas de texto seguro, generadas por plantillas del servidor, y mantiene texto genérico para el resto de los eventos. La campana funciona en Expo Go; la recepción externa en iPhone sigue pendiente de firma e instalación.

## Apertura y lectura — 2/12/2026
La campana y los push abren el pedido, conversación o reclamo relacionado. La app resuelve el ID de aviso mediante una consulta autenticada, sin confiar en destinos incluidos en el payload. Los enlaces web seleccionan la sección correspondiente del panel; si el pedido dejó de estar disponible se informa al usuario. Los reclamos abren su legajo, no el formulario de alta.

Al mostrar mensajes se confirman sus IDs (máximo 50 por lote). El servidor verifica participantes, revisión vigente y autor, y marca únicamente las notificaciones propias de esos mensajes. No se marcan mensajes nuevos que no se hayan cargado. En web, los chats de pestañas ocultas no se confirman. Los chats terminados conservan sólo lectura. La entrega y apertura de push nativos aún requiere prueba con una compilación instalada y credenciales.
