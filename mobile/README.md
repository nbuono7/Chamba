# Chamba móvil — primera etapa

App React Native + Expo para iOS y Android, separada de la web y sin cambios en el servidor.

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
- Ingreso con usuario y contraseña existentes. Token nativo en SecureStore; la vista web guarda la sesión solo en memoria. No se guarda la contraseña.
- Catálogo real con buscador, logos e íconos originales y casa ilustrada.
- Consulta de pedidos por rol, lista de trabajos con chat habilitado y saldos reales del entorno simulado.
- Estados de carga, errores, reintento y renovación manual de la lista de trabajos.

- Registro nativo por pasos de Cliente, Socio y Empresa, con selección de fotos/documentos, múltiples especialidades para socios, matrículas y ARCA condicional. Confirmación y reenvío de código por email, con recuperación de verificación pendiente. Usa los endpoints existentes; los profesionales siguen pendientes de revisión.

- Publicación nativa de pedidos: descripción, urgencia, dirección guardada o nueva, destinatario general o favorito, revisión y confirmación. Actualiza Mis trabajos al publicar. Ante una respuesta incierta, invita a revisar los pedidos antes de repetir el envío.

- Ofertas nativas: cotización profesional, listado por trabajo, contraofertas de ambos roles y acuerdo de precio del profesional; sección Mis ofertas. Importes y comisión estimada usan la configuración del servidor. La contratación/pago del Cliente continúa explícitamente en la web.

## Pendiente antes de una beta funcional

- Confirmación de contratación/pago, diagnóstico asistido por IA y cierre de trabajos dentro de la app.
- Chat nativo, notificaciones y detalle de trabajos.
- Movimientos, retiros, códigos y reclamos nativos.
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
