# Chamba móvil

App React Native + Expo para iOS y Android, con navegación propia y el mismo servidor que la web.

## Ejecutar

Con Node.js 24 y npm, desde esta carpeta:

```sh
npm ci
npm start
```

Escanear el QR desde Expo Go compatible con SDK 58, con el teléfono y la computadora en la misma red. La disponibilidad y compatibilidad de Expo Go debe comprobarse en cada dispositivo. Si hace falta un development build, se requiere configurar el proyecto de Expo y las credenciales de firma. Para una vista de desarrollo en el navegador: `npm run web`.

## Implementado

- Cinco pestañas con navegación nativa: Inicio, Mis trabajos, Mensajes, Billetera y Perfil.
- Menú lateral con cambio de modo para Socios y Empresas aprobados.
- Cuenta en revisión limitada al modo Cliente, con aviso personalizado.
- Apariencia clara, oscura o del dispositivo; preferencia guardada en dispositivos nativos.
- Ingreso con usuario y contraseña existentes. Token nativo en SecureStore; la vista web conserva la sesión en el navegador. No se guarda la contraseña.
- Catálogo real con buscador, logos e íconos originales y casa ilustrada.
- Consulta de pedidos por rol, conversaciones activas por nombre y saldos reales del entorno simulado.
- Estados de carga, errores, reintento y renovación manual de la lista de trabajos.

- Registro nativo por pasos de Cliente, Socio y Empresa, con selección de fotos/documentos, múltiples especialidades para socios, matrículas y ARCA condicional. Confirmación y reenvío de código por email, con recuperación de verificación pendiente. Usa los endpoints existentes; los profesionales siguen pendientes de revisión.

- Publicación nativa de pedidos: descripción, urgencia, dirección guardada o nueva, destinatario general o favorito, revisión y confirmación. Actualiza Mis trabajos al publicar. Ante una respuesta incierta, invita a revisar los pedidos antes de repetir el envío.

- Ofertas nativas: cotización profesional, listado por trabajo, contraofertas de ambos roles y acuerdo de precio del profesional; sección Mis ofertas. Importes y comisión estimada usan la configuración del servidor. La contratación y el pago simulado están disponibles en la app, con aceptación de condiciones y comprobación del precio.

## Pendiente antes de una beta funcional

- Prueba integrada del diagnóstico IA con el proveedor configurado.
- Notificaciones push del sistema y ampliación del detalle de trabajos.

- Pruebas de interfaz, accesibilidad y rendimiento en iPhone y Android reales.
- Identificadores definitivos, iconos de instalación, cuentas Expo/Apple/Google, firma y publicación.

Durante esta etapa las acciones pendientes enlazan explícitamente a la web. El navegador puede pedir iniciar sesión nuevamente: la app no transmite tokens en enlaces. La app no es todavía una versión lista para las tiendas.

## Configuración

`EXPO_PUBLIC_API_URL` permite apuntar a un backend de prueba. Por defecto se consulta el backend actual de Chamba. No introducir claves privadas ni credenciales Supabase en variables `EXPO_PUBLIC_*`. Los permisos se siguen verificando en el servidor; cambiar el modo de navegación no cambia el rol guardado.

## Validación

```sh
npm run typecheck
npm test
npx expo export --platform all --output-dir dist
```

La exportación valida los bundles de JavaScript y recursos. No produce un APK/IPA firmado ni demuestra rendimiento o comportamiento en dispositivos reales.

### Probar el registro

Actualizar también package.json, package-lock.json y app.json; ejecutar `npm ci` y reiniciar Metro. Para probar sin crear cuentas reales, configurar `EXPO_PUBLIC_API_URL` con un backend de pruebas antes de iniciar Expo. No se crearon cuentas ni se enviaron correos durante la validación automática. Verificar en iOS y Android: registro de Cliente; Socio con Plomería y otra especialidad (ARCA obligatorio); Empresa sin campos individuales; cancelar selección de archivos; volver entre pasos; código incorrecto y reenvío; ingreso de un profesional pendiente en modo Cliente.

### Probar pedidos

En un backend de prueba: elegir rubro desde Inicio, describir el problema, seleccionar dirección y urgencia, revisar y publicar; comprobar Mis trabajos. Repetir como Socio/Empresa en modo Cliente (incluido pendiente), con un favorito y con una dirección nueva. Simular caída de red al publicar y comprobar que no se reenvíe automáticamente. El flujo no cobra ni acepta ofertas. El diagnóstico IA y sus fotos siguen pendientes de migración a la app.

### Probar ofertas

En cuentas de prueba: abrir Ver ofertas desde una oportunidad y cotizar; como Cliente abrir el pedido y contraofertar; volver al profesional, actualizar y acordar el precio. Comprobar que una cuenta pendiente no pueda cotizar y sí pueda negociar como Cliente en su propio pedido. Confirmación de contratación/pago, rechazo con penalización y reinicio de búsqueda siguen disponibles en la web. No se realizaron ofertas ni movimientos sobre cuentas reales durante las comprobaciones automáticas.

## Favoritos, conversaciones y ofertas

- Elegir un favorito desde el nuevo pedido; agregarlos desde las ofertas y quitarlos desde Perfil.
- Campana de notificaciones; aviso al profesional elegido como favorito. Los pedidos de sus clientes favoritos se destacan en dorado, incluso si no son exclusivos.
- Mensajes muestra conversaciones con el nombre de la otra persona. El código de finalización bloquea nuevos mensajes; el historial sigue disponible en modo lectura, también en trabajos archivados.
- Perfil muestra datos de la cuenta y permite agregar, quitar y elegir la ubicación principal.
- Profesionales habilitados pueden comparar precios y editar su oferta antes de la aceptación/pago. No se muestran identidades de competidores.

### Actualizar una copia descargada

Descargar nuevamente la rama `mobile/expo-foundation`, extraerla en una carpeta nueva y abrir una terminal dentro de `mobile`. Ejecutar `npm ci` y luego `npx expo start --clear`. Si Expo solicita sesión, ejecutar `npx expo login` antes de iniciar. Conservar cualquier `.env` propio y no compartirlo. No copiar `node_modules` de la versión anterior.

### Verificación manual pendiente en dispositivo

Con cuentas y pedidos de prueba: marcar un profesional como favorito, comprobar su notificación y el dorado; pedirle un trabajo; comparar dos ofertas y editar una antes de aceptar; verificar que no se puede editar después. Probar chat en ambos teléfonos, desconectar/reconectar durante un envío y finalizar mediante código: debe quedar en modo lectura y bloquear nuevos mensajes. Revisar direcciones y modos claro/oscuro en iPhone y Android. Las pruebas automáticas y la exportación no sustituyen estas pruebas en celulares reales.

Los pedidos admiten hasta cuatro fotos privadas (JPG, PNG o WebP, hasta 8 MB cada una). Se pueden revisar y quitar antes de publicar; el detalle permite ampliarlas. Sólo las partes del trabajo y los profesionales habilitados para cotizar pueden verlas.

### Reclamos desde la app

Billetera → Mis reclamos permite crear reclamos de conducta o dinero y presentar un descargo, con hasta cinco imágenes. El servidor valida participantes y plazos. Los reintentos conservan el identificador mientras el formulario sigue abierto. Ante un envío incierto, revisar la lista antes de crear otro.

Verificación manual pendiente: crear ambos tipos en cuentas de prueba; adjuntar y quitar fotos; responder desde la contraparte; rechazar respuestas fuera de plazo; simular pérdida de conexión y reintentar. No se crearon reclamos sobre cuentas reales durante los controles automáticos.

### Retiro simulado nativo

Billetera → Retirar saldo simulado: importe en pesos sin separadores de miles, destino, motivo y contraseña. Confirmación explícita; no se envía dinero real. La contraseña no se persiste. La solicitud pendiente se conserva en SecureStore en dispositivos y en memoria en la vista web, con el mismo UUID para reintentos. El servidor verifica saldo y evita duplicados.

Probar en cuentas de prueba: saldo insuficiente, contraseña incorrecta, reintento tras desconexión y cierre/reapertura, doble toque, actualización de saldo y movimientos. Estas verificaciones en dispositivo siguen pendientes; no se realizaron retiros en cuentas reales.

### Detalle de reclamos

Billetera → Mis reclamos → Ver detalle e imágenes: participantes, descripción, descargo, resolución e historial. Las fotos se amplían dentro de la app; Actualizar renueva los enlaces privados temporales. Probar en dispositivo con adjuntos, sin adjuntos y tras el vencimiento del enlace. El endpoint existente restringe el acceso a las partes y administradores.

### Orientación IA al crear un pedido

El análisis opcional usa la descripción y hasta cuatro fotos mediante el endpoint existente. Muestra orientación, rango estimado y urgencia sugerida; sólo cambia la urgencia si el usuario lo elige. Editar texto o fotos oculta el resultado anterior. Un error no impide publicar. No se hicieron llamadas al proveedor de IA durante las pruebas automáticas. Verificar en dispositivo análisis con y sin fotos, respuesta lenta, indisponibilidad y edición posterior.

### Sesiones persistentes

Clientes, Socios y Empresas conservan su sesión al cerrar y reabrir. El backend registra una sesión revocable por dispositivo, sin vencimiento automático; Cerrar sesión la revoca antes de borrar el token local. Se conservan los controles de cambio de contraseña, rol, estado y versión de sesión. Administración mantiene una hora de duración y MFA. Las sesiones antiguas todavía válidas se actualizan al abrir; una sesión antigua ya vencida requiere ingresar una vez. Borrar datos del navegador/app también elimina el acceso local.

Verificación manual pendiente: ingresar en iOS/Android/web, cerrar completamente y reabrir, cerrar sesión y comprobar el rechazo del token anterior, repetir con Socio y Empresa. Sin red, la app permite reintentar recuperar la sesión sin borrar credenciales; para revocar al cerrar sesión se requiere conexión.
