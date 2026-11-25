# Empresas como prestadores

La empresa usa una cuenta de tipo socio con datos empresariales separados. El nombre comercial es el nombre visible. El Cliente contrata, conversa y paga a esa cuenta; la asignación y comunicación con empleados ocurre fuera de ChamBA. No se crean cuentas de empleados ni se divide el saldo entre ellos.

Los formularios de socio independiente y empresa son mutuamente excluyentes: el inactivo queda oculto y deshabilitado, y el envío lee únicamente los campos de la opción elegida. No se exige un alta individual adicional a la empresa.

Registro: /registro?tipo=empresa, también disponible desde el botón «¿Sos empresa? Registrate acá». Pide razón social, CUIT con dígito verificador, domicilio fiscal, responsable y cargo, declaración de representación, DNI privado del responsable y logo. Mantiene dirección operativa, servicio y experiencia. No pide matrícula ni titular individual: exige declarar «Todos mis profesionales cuentan con matrícula en los rubros exigidos», con fecha registrada. Esta declaración no constituye verificación automática.

La solicitud queda pendiente y requiere confirmación de email y aprobación administrativa. El formato de CUIT no acredita inscripción fiscal ni representación. Administración debe verificar razón social/CUIT, autorización del responsable y habilitaciones, solicitando la documentación pertinente antes de aprobar. Los datos empresariales privados aparecen únicamente en la cuenta propia y administración; las ofertas exponen solo una etiqueta Empresa. No se permite cambiar la identidad empresarial desde la edición de perfil. Un índice único evita múltiples cuentas empresariales con el mismo CUIT.

Los pagos siguen simulados. Custodia, comisión, códigos, reclamos, sanciones y retiros usan el identificador de la cuenta de empresa, sin modificar sus reglas. El logo conserva la misma regla de visibilidad que la foto de un socio: se comparte tras confirmar el pago.

Migración aditiva company_accounts: columna nullable usuarios.empresa, validación de estructura, índice único y ampliación de chamba_register. Compatible con cuentas existentes y el servidor anterior; no requiere pausa de escrituras.

Validación: npm run build, incluyendo selección del formulario, CUIT inválido/duplicado, autorización, restricción de cambios de identidad, registro transaccional y liquidación al saldo de la empresa.

El socio independiente puede agregar hasta 10 especialidades, con matrícula y organismo por rubro cuando el registro los exige. Debe adjuntar una constancia de inscripción en ARCA si selecciona al menos un rubro que exige matrícula; para los demás es opcional. Se admite (PDF/JPG/PNG/WEBP, hasta 8 MB), almacenada en identificaciones privado. Administración → Usuarios → Socios → Ver muestra las matrículas y un enlace temporal a la constancia. El dashboard también ofrece Revisar para pendientes.

La migración registration_documents_specialties agrega especialidades_detalle y documento_fiscal_path, manteniendo compatibilidad con cuentas previas. El archivo se guarda con los demás documentos en el registro transaccional y conserva el mecanismo de recuperación ante respuestas de escritura perdidas.
