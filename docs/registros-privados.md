# Registros privados
Acceso en `/registros-privados`, sólo para la cuenta titular aprobada y con sesión administrativa/MFA. Cada consulta y exportación queda auditada.

El botón «Descargar Excel (.xlsx)» descarga todos los registros del tipo y rango de creación seleccionados, no sólo la página actual. Límite de 10.000 filas principales: si se supera, se exige acotar fechas y no se entrega un archivo incompleto. CSV sigue disponible por API para compatibilidad.

Los archivos tienen encabezados congelados, filtros, anchos de columna y valores numéricos. Los importes del Excel están en pesos ARS; el JSON/CSV conserva sus unidades originales explícitas. DNI, teléfonos, CUIT y matrículas se mantienen como texto para preservar ceros iniciales. El texto de usuarios se escribe como cadenas, nunca como fórmulas ni hipervínculos.

Personas incluye hojas separadas para ubicaciones, especialidades y empresas, vinculadas por ID. Trabajos incluye pagos, comisiones, beneficios y horas hasta el código. Reclamos incluye partes, descripción, descargo, resolución y repartos. Cada archivo incluye una hoja de aclaraciones. Los pagos siguen simulados; la reserva estimada del procesador no es un gasto real.

No se exportan contraseñas, tokens ni enlaces firmados a documentos. Los documentos disponibles se abren desde la ficha con enlaces temporales. La exportación no incorpora las imágenes como archivos adjuntos.

Fechas en Excel: celdas de fecha nativas con formato dd/mm/aaaa; los eventos incluyen HH:mm de Argentina (America/Argentina/Buenos_Aires). Las fechas de nacimiento no se desplazan por zona horaria. La ficha privada también muestra los eventos en hora argentina.
