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

## Pendiente antes de una beta funcional

- Registro nativo completo de Cliente, Socio y Empresa (incluidos documentos, especialidades, matrículas, ARCA y verificación del correo).
- Pedidos, ofertas, contraofertas y confirmaciones dentro de la app.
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
