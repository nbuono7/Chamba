const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));
const {changaCopy}=require('./lib/changa-copy.cjs');

// Usamos Resend (gratis hasta 3000 emails/mes)
// Si no tenés cuenta en Resend, los emails se saltean sin romper la app
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@chamba.app';

async function sendEmail(to, subject, html, idempotencyKey, marketingUrl) {
  if (!RESEND_API_KEY) {
    throw new Error('El servicio de email no está configurado.');
  }
  try {
    const response=await fetch('https://api.resend.com/emails', {
      signal:AbortSignal.timeout(15000),
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${RESEND_API_KEY}`, ...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{}) },
      body: JSON.stringify({ from: `ChamBA <${marketingUrl ? (process.env.PROMOTIONS_FROM_EMAIL || 'promociones@chambaok.com.ar') : FROM_EMAIL}>`, to, subject,
        html: html + `<footer style="font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#555;margin-top:28px;padding-top:16px;border-top:1px solid #ddd">No respondas a este correo. Para asistencia, escribinos a <a href="mailto:asistencia@chambaok.com.ar">asistencia@chambaok.com.ar</a>.${marketingUrl ? `<p><a style="color:#555;text-decoration:underline" href="${marketingUrl}">Dejar de recibir promociones</a>. Esta baja no afecta tus códigos de acceso ni los avisos necesarios de tus operaciones.</p><p>Podés solicitar el retiro o bloqueo total o parcial de tus datos para publicidad. Ley 25.326, artículo 27, inciso 3: “El titular podrá en cualquier momento solicitar el retiro o bloqueo de su nombre de los bancos de datos a los que se refiere el presente artículo.”</p><p>Decreto 1558/01, Anexo I, artículo 27, párrafo tercero: “En toda comunicación con fines de publicidad que se realice por correo, teléfono, correo electrónico, Internet u otro medio a distancia a conocer, se deberá indicar, en forma expresa y destacada, la posibilidad del titular del dato de solicitar el retiro o bloqueo, total o parcial, de su nombre de la base de datos. A pedido del interesado, se deberá informar el nombre del responsable o usuario del banco de datos que proveyó la información.”</p>` : ''}</footer>`,
        ...(marketingUrl ? {headers:{'List-Unsubscribe':`<${marketingUrl}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}} : {}) })
    });
    if(!response.ok)throw new Error('El proveedor rechazó el email ('+response.status+').');
  } catch(e) { console.error('Error enviando email:', e.message);throw e; }
}

// Email: bienvenida al cliente
async function emailBienvenidaCliente(nombre, email) {
  await sendEmail(email, '¡Bienvenido a ChamBA!', `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#1D9E75">¡Hola ${nombre}! 👋</h2>
      <p>Tu cuenta en <strong>ChamBA</strong> fue creada exitosamente.</p>
      <p>Ya podés ingresar y pedir tu primer servicio.</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#1D9E75;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px">Ir a mi panel →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: socio aprobado
async function emailSocioAprobado(nombre, email) {
  await sendEmail(email, '¡Tu solicitud fue aprobada! 🎉', `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#1D9E75">¡Felicitaciones ${nombre}!</h2>
      <p>Tu solicitud para ser socio de <strong>ChamBA</strong> fue <strong>aprobada</strong>.</p>
      <p>Ya podés ingresar a tu panel y ver las tareas que te asignemos.</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#1D9E75;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px">Ir a mi panel →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: socio rechazado
async function emailSocioRechazado(nombre, email) {
  await sendEmail(email, 'Actualización sobre tu solicitud en ChamBA', `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#111">Hola ${nombre}</h2>
      <p>Lamentablemente tu solicitud para unirte a ChamBA no fue aprobada en esta oportunidad.</p>
      <p>Si tenés preguntas, respondé este email y te ayudamos.</p>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: nueva tarea asignada al socio
async function emailNuevaTarea(nombreSocio, emailSocio, servicio, descripcion) {
  await sendEmail(emailSocio, `Nueva tarea asignada: ${servicio}`, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#1D9E75">¡Tenés una nueva tarea! 🔧</h2>
      <p>Hola <strong>${nombreSocio}</strong>, ChamBA te asignó una nueva Changa:</p>
      <div style="background:#f4f5f4;border-radius:8px;padding:16px;margin:16px 0">
        <strong>Servicio:</strong> ${servicio}<br/>
        <strong>Descripción:</strong> ${descripcion}
      </div>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#1D9E75;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:8px">Ver en mi panel →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: pedido recibido al cliente
async function emailPedidoRecibido(nombreCliente, emailCliente, servicio) {
  await sendEmail(emailCliente, `Recibimos tu pedido de ${servicio}`, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#1D9E75">¡Pedido recibido! 📋</h2>
      <p>Hola <strong>${nombreCliente}</strong>, recibimos tu pedido de <strong>${servicio}</strong>.</p>
      <p>Nuestro equipo lo va a revisar y te avisamos cuando tengamos un profesional disponible.</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#1D9E75;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px">Ver estado →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: código de verificación (registro) o de inicio de sesión
async function emailCodigoVerificacion(nombre, email, codigo, tipo) {
  const titulo = tipo === 'registro' ? 'Confirmá tu email' : 'Tu código para iniciar sesión';
  const texto = tipo === 'registro'
    ? 'Usá este código para confirmar tu email y activar tu cuenta en ChamBA.'
    : 'Usá este código para iniciar sesión en ChamBA.';
  await sendEmail(email, `${titulo} — Tu código es ${codigo}`, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#1D9E75">Hola ${nombre} 👋</h2>
      <p>${texto}</p>
      <div style="background:#f4f5f4;border-radius:8px;padding:20px;margin:20px 0;text-align:center">
        <span style="font-size:32px;font-weight:700;letter-spacing:6px;color:#111">${codigo}</span>
      </div>
      <p style="color:#888;font-size:13px">Este código vence en 10 minutos. Si no lo pediste vos, ignorá este mensaje.</p>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: nueva oferta (o contraoferta) recibida
async function emailNuevaOferta(nombre, email, servicio, precio, esContraoferta = false) {
  const asunto = esContraoferta ? `Nueva contraoferta para tu Changa de ${servicio}` : `Nueva oferta para tu Changa de ${servicio}`;
  await sendEmail(email, asunto, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#E2662D">${esContraoferta ? '💬 Nueva contraoferta' : '📬 Nueva oferta recibida'}</h2>
      <p>Hola <strong>${nombre}</strong>, tenés una ${esContraoferta ? 'contraoferta' : 'nueva oferta'} de <strong>$${Number(precio).toLocaleString('es-AR')}</strong> para tu Changa de <strong>${servicio}</strong>.</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#E2662D;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px">Ver oferta →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: nuevo mensaje en el chat de una Changa
async function emailNuevoMensaje(nombre, email, servicio, idempotencyKey) {
  await sendEmail(email, `Tenés un mensaje esperando — ${servicio}`, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#E2662D">💬 Tenés un mensaje</h2>
      <p>Hola <strong>${nombre}</strong>, tenés un mensaje de la Changa de <strong>${servicio}</strong> esperando en ChamBA.</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#E2662D;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:8px">Ver mensaje →</a>
      <p style="color:#888;font-size:13px;margin-top:20px">Este es el último aviso que vas a recibir de esta Changa hasta que cambie de estado (por ejemplo, de "en proceso" a "completado") — estate atento a novedades en ChamBA.</p>
      <p style="color:#888;font-size:12px;margin-top:16px">ChamBA — Profesionales del hogar</p>
    </div>`,idempotencyKey);
}

// Email: recordatorio de que el código está por vencer
async function emailCodigoPorVencer(nombre, email, tipo) {
  const contexto = tipo === 'registro' ? 'para confirmar tu email' : 'para iniciar sesión';
  await sendEmail(email, 'Tu código de ChamBA está por vencer', `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#B84F1F">⏳ Tu código está por vencer</h2>
      <p>Hola ${nombre ? nombre : ''}, el código que te mandamos ${contexto} vence en menos de 2 minutos.</p>
      <p>Si todavía no lo usaste, pedí uno nuevo desde la pantalla donde lo estabas ingresando.</p>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: link para restablecer la contraseña
async function emailRestablecerPassword(nombre, email, link) {
  await sendEmail(email, 'Restablecé tu contraseña de ChamBA', `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#E2662D">🔑 Restablecé tu contraseña</h2>
      <p>Hola ${nombre ? nombre : ''}, recibimos un pedido para cambiar la contraseña de tu cuenta en ChamBA.</p>
      <a href="${link}" style="display:inline-block;background:#E2662D;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:8px">Cambiar mi contraseña →</a>
      <p style="color:#888;font-size:13px;margin-top:20px">Este link vence en 1 hora. Si no pediste esto, ignorá el mensaje — tu contraseña actual sigue funcionando igual.</p>
      <p style="color:#888;font-size:12px;margin-top:16px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

// Email: nueva disputa (aviso al admin)
async function emailNuevaDisputa(nombreAdmin, emailAdmin, servicio, motivo) {
  await sendEmail(emailAdmin, `⚠️ Nueva disputa: ${servicio}`, `
    <div style="font-family:sans-serif;max-width:500px;margin:0 auto;padding:24px">
      <h2 style="color:#B84F1F">⚠️ Se reportó un problema</h2>
      <p>Hola ${nombreAdmin}, alguien reportó un problema en una Changa de <strong>${servicio}</strong>.</p>
      <p><strong>Motivo:</strong> ${motivo}</p>
      <a href="https://chambaok.com.ar/login" style="display:inline-block;background:#E2662D;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;margin-top:16px">Ver en el panel →</a>
      <p style="color:#888;font-size:12px;margin-top:24px">ChamBA — Profesionales del hogar</p>
    </div>`);
}

module.exports = { emailBienvenidaCliente, emailSocioAprobado, emailSocioRechazado, emailNuevaTarea, emailPedidoRecibido, emailCodigoVerificacion, emailNuevaOferta, emailNuevoMensaje, emailCodigoPorVencer, emailNuevaDisputa, emailRestablecerPassword };


const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const [name,fn] of Object.entries(module.exports))module.exports[name]=(...args)=>fn(...args.map((value,index)=>index!==1 && typeof value==='string'?escapeHTML(value):value));

// Event content is escaped here; the durable outbox supplies a stable provider key.
module.exports.emailEvento=(email,title,message,id)=>sendEmail(email,changaCopy(title),`<h2>${escapeHTML(changaCopy(title))}</h2><p>${escapeHTML(changaCopy(message))}</p><p><a href="https://chambaok.com.ar/reclamos">Abrir Reclamos y saldo</a></p>`, 'chamba-event-'+id);

module.exports.emailPromocion=(email,title,message,id,url)=>sendEmail(email,changaCopy(title),`<h2>${escapeHTML(changaCopy(title))}</h2><p>${escapeHTML(changaCopy(message))}</p><p><a href="https://chambaok.com.ar/beneficios">Ver Códigos y bonos</a></p>`,'chamba-promo-'+id,url);
