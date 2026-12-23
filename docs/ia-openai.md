# IA de ChamBA: OpenAI y guía conversacional

- Backend exclusivamente: OPENAI_API_KEY en Render. Nunca en web, Expo, Git ni registros.
- OPENAI_MODEL opcional; predeterminado gpt-6.1-terra (verificado en documentación oficial el 22/12/2026). Responses API, salida JSON estricta, imágenes, store:false, timeout 25 s. No reintenta llamadas pagas automáticamente.
- /api/analizar conserva los campos numéricos y de comisión para clientes anteriores. Las estimaciones de ese contrato antiguo siguen siendo orientativas. Nuevos recorridos no solicitan precios.
- /api/ia/conversar: autenticación y límite compartido de 20 consultas por cuenta/15 min; máximo 12 turnos previos, 24.000 caracteres de historial, 4 fotos de 8 MB, formatos reales JPG/PNG/WEBP. No modifica pedidos, pagos, mensajes ni usuarios.
- Chat independiente /asistente; guía en formularios web y móvil. Historial efímero en memoria de la vista, no historial permanente. Resumen y fotos pasan al pedido solo con acción explícita. El usuario revisa y publica por el flujo existente.
- Los mensajes/fotos se envían a OpenAI; aviso visible antes de enviar. store:false no equivale a prometer retención cero del proveedor.
- Instrucciones de seguridad: hipótesis, preguntas por turno, comprobaciones no invasivas, detención ante gas/electricidad/incendio/refrigerantes/estructura. El modelo puede equivocarse; no es una evaluación presencial ni una garantía de seguridad.
- Fallos, rechazo, respuesta truncada y falta de credenciales retornan error genérico sin exponer secretos; crear pedidos manualmente sigue disponible.

## Verificación
npm run build; cd mobile && npm run typecheck && npm run lint && npm test.
Pruebas adicionales cubren payload OpenAI, rechazo/timeout, límites, estructura antigua, uso explícito del resumen, XSS y reintento sin perder texto.
Antes de confirmar conexión real: probar una consulta autenticada y una segunda respuesta en producción; verificar también un caso de riesgo. No publicar una Changa ficticia.

## Reversión
El cambio no migra la base ni altera pagos. Para volver a la versión anterior, revertir el commit de integración en main y esperar despliegues de Render y Vercel. Conservar ANTHROPIC_API_KEY hasta terminar verificación real. No se envían datos automáticamente a Anthropic como fallback.
