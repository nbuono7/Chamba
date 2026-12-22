
const BACKEND = 'https://chamba-backend-vurx.onrender.com';
let tipoSeleccionado = null;
let esEmpresa = false;
let emailRegistrado = '';
let timerReenvio = null;
let catalogoEspecialidades = [];

function mostrarNotaEspecialidad(select) {
  let nota=select.parentElement.querySelector('[data-nota-rubro]');
  if(!nota){nota=document.createElement('p');nota.dataset.notaRubro='';nota.className='field-hint';nota.setAttribute('aria-live','polite');select.after(nota);}
  nota.textContent=catalogoEspecialidades.find(e=>e.nombre===select.value)?.nota_registro||'';
  nota.hidden=!nota.textContent;
}


// Rubros con matrícula habilitante exigida por ley/normativa (no es una lista completa de "requisitos",
// es la que determina si desbloqueamos el bloque de matrícula obligatoria en el registro).
const RUBROS_MATRICULA_OBLIGATORIA = {
  'Gas': 'La matrícula de gasista es obligatoria por ley (Decreto 1738/92) y la otorga la distribuidora de gas de tu zona (MetroGAS, Naturgy o Camuzzi), no ENARGAS directamente.',
  'Electricidad': 'Se exige para conexiones nuevas, ampliaciones de potencia y habilitaciones comerciales. La otorga un colegio profesional o ente regulador según tu jurisdicción.',
  'Plomería': 'Si trabajás en CABA, la otorga la Agencia Gubernamental de Control (AGC). Si además hacés Changas de gas, necesitás la matrícula de gasista por separado.'
};

function campoPrestador(id) { return document.getElementById((esEmpresa ? 'empresa-' : '') + id); }

function actualizarRequisitoArca() {
  const campos=[document.getElementById('f-especialidad'),...document.querySelectorAll('.especialidad-extra select')];
  const obligatorio=tipoSeleccionado==='socio'&&!esEmpresa&&campos.some(el=>!!RUBROS_MATRICULA_OBLIGATORIA[el.value]);
  document.getElementById('f-documento-fiscal').required=obligatorio;
  document.querySelector('label[for="f-documento-fiscal"]').textContent='Constancia de inscripción en ARCA (monotributo / responsable inscripto)'+(obligatorio?' — obligatoria *':' (opcional)');
  return obligatorio;
}

function onCambioEspecialidad() {
  mostrarNotaEspecialidad(campoPrestador('f-especialidad'));
  if(esEmpresa)return;
  const exige=!!RUBROS_MATRICULA_OBLIGATORIA[document.getElementById('f-especialidad').value];
  document.getElementById('matricula-principal').hidden=!exige;
  document.getElementById('bloque-matricula-obligatoria').hidden=!exige;
  actualizarRequisitoArca();
}
let siguienteEspecialidad=0;
function agregarEspecialidad() {
  const contenedor=document.getElementById('otras-especialidades');
  if(contenedor.children.length>=9)return showError('Podés agregar hasta 10 especialidades.');
  const id='especialidad-extra-'+(++siguienteEspecialidad),fila=document.createElement('div');
  fila.className='especialidad-extra';
  const campo=(nombre,texto,tipo='input')=>{
    const grupo=document.createElement('div');grupo.className='form-group';
    const label=document.createElement('label');label.htmlFor=id+'-'+nombre;label.textContent=texto;
    const input=document.createElement(tipo);input.id=label.htmlFor;input.dataset.campo=nombre;
    grupo.append(label,input);fila.append(grupo);return input;
  };
  const select=campo('especialidad','Otra especialidad *','select');
  select.replaceChildren(...[...document.getElementById('f-especialidad').options].map(o=>o.cloneNode(true)));
  const matricula=campo('matricula','Número de matrícula *'),organismo=campo('organismo','Organismo de la matrícula *');
  const actualizar=()=>{mostrarNotaEspecialidad(select);const exige=!!RUBROS_MATRICULA_OBLIGATORIA[select.value];matricula.parentElement.hidden=!exige;organismo.parentElement.hidden=!exige;actualizarRequisitoArca();};
  select.addEventListener('change',actualizar);actualizar();
  const quitar=document.createElement('button');quitar.type='button';quitar.textContent='Quitar especialidad';quitar.addEventListener('click',()=>{fila.remove();actualizarRequisitoArca();});fila.append(quitar);contenedor.append(fila);actualizarRequisitoArca();
}
function especialidadesDelSocio() {
  const rows=[{especialidad:document.getElementById('f-especialidad').value,matricula:document.getElementById('f-matricula').value.trim(),organismo:document.getElementById('f-matricula-organismo').value.trim()},
   ...[...document.querySelectorAll('.especialidad-extra')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-campo]')].map(el=>[el.dataset.campo,el.value.trim()])))];
  if(rows.some(r=>!r.especialidad))throw Error('Elegí cada especialidad o quitá la fila vacía.');
  if(new Set(rows.map(r=>r.especialidad)).size!==rows.length)throw Error('No repitas especialidades.');
  for(const row of rows){
    if(RUBROS_MATRICULA_OBLIGATORIA[row.especialidad]) {if(!row.matricula||!row.organismo)throw Error('Completá la matrícula y el organismo de '+row.especialidad+'.');}
    else {row.matricula='';row.organismo='';}
  }
  return rows;
}

function selectTipo(tipo) {
  esEmpresa=tipo==='empresa';
  document.getElementById('birth-registration').hidden=esEmpresa;
  document.getElementById('f-nacimiento').disabled=esEmpresa;
  document.getElementById('f-nacimiento').required=!esEmpresa;
  tipoSeleccionado = esEmpresa?'socio':tipo;
  tipo=tipoSeleccionado;
  document.getElementById('referral-registration').hidden=tipo!=='socio';
  document.getElementById('empresa-fields').hidden=!esEmpresa;
  document.querySelector('label[for="f-nombre"]').textContent=esEmpresa?'Nombre comercial *':'Nombre completo *';
  document.querySelector('label[for="f-direccion"]').textContent=esEmpresa?'Domicilio operativo *':'Dirección donde vivís *';
  document.getElementById('datos-contacto-titulo').textContent=esEmpresa?'Contacto y acceso de la empresa':'Datos personales';
  for(const [id,activo] of [['empresa-fields',esEmpresa],['socio-fields',tipo==='socio'&&!esEmpresa]]) {
    const bloque=document.getElementById(id);
    bloque.hidden=!activo;
    bloque.querySelectorAll('input,select,textarea,button').forEach(el=>el.disabled=!activo);
  }
  actualizarRequisitoArca();
  document.getElementById('tipo-empresa').classList.toggle('selected',esEmpresa);
  document.getElementById('tipo-cliente').classList.toggle('selected', tipo === 'cliente');
  document.getElementById('tipo-socio').classList.toggle('selected', tipo === 'socio' && !esEmpresa);
  document.getElementById('form-card').style.display = 'block';
  document.getElementById('socio-fields').classList.toggle('visible', tipo === 'socio' && !esEmpresa);
  document.getElementById('btn-submit').textContent = tipo === 'cliente' ? 'Crear cuenta' : 'Enviar solicitud';
  document.getElementById('form-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function leerArchivoComoDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

let timerChequeoUsuario = null;
let usuarioDisponible = false;

function chequearUsuario() {
  const input = document.getElementById('f-usuario');
  const estado = document.getElementById('usuario-estado');
  const sugerenciasBox = document.getElementById('usuario-sugerencias');
  input.value = input.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
  const valor = input.value;
  usuarioDisponible = false;
  sugerenciasBox.innerHTML = Chamba.html('');
  clearTimeout(timerChequeoUsuario);

  if (!valor) {
    estado.textContent = '3 a 20 caracteres: minúsculas, números y guion bajo (_), sin espacios ni acentos.';
    estado.style.color = 'var(--text-soft)';
    return;
  }
  if (valor.length < 3) {
    estado.textContent = 'Muy corto — necesita al menos 3 caracteres.';
    estado.style.color = '#a32d2d';
    return;
  }
  estado.textContent = 'Chequeando disponibilidad...';
  estado.style.color = 'var(--text-soft)';
  timerChequeoUsuario = setTimeout(async () => {
    try {
      const r = await Chamba.response(`${BACKEND}/api/usuarios/chequear-usuario?nombre_usuario=${encodeURIComponent(valor)}`);
      const data = await r.json();
      if (data.disponible) {
        usuarioDisponible = true;
        estado.textContent = '✓ Disponible';
        estado.style.color = '#1a8f5e';
      } else {
        usuarioDisponible = false;
        estado.textContent = data.error || 'Ese usuario ya existe.';
        estado.style.color = '#a32d2d';
        if (Array.isArray(data.sugerencias) && data.sugerencias.length) {
          sugerenciasBox.innerHTML =
            Chamba.html('<span style="font-size:12px;color:var(--text-soft);width:100%">¿Probás con alguna de estas?</span>' +
            data.sugerencias.map(s => `<button type="button" class="chip-sugerencia" ${Chamba.bind("click",function(event){elegirSugerenciaUsuario(`${s}`)})}>${Chamba.escape(s)}</button>`).join(''));
        }
      }
    } catch (e) {
      estado.textContent = 'No pudimos chequear la disponibilidad. Probá de nuevo.';
      estado.style.color = '#a32d2d';
    }
  }, 500);
}

function elegirSugerenciaUsuario(valor) {
  document.getElementById('f-usuario').value = valor;
  chequearUsuario();
}

function validarPassword(pass) {
  if (!pass || pass.length <= 6) return 'La contraseña tiene que tener más de 6 caracteres.';
  if (!/[A-Za-z]/.test(pass)) return 'La contraseña tiene que incluir al menos una letra.';
  if (!/[0-9]/.test(pass)) return 'La contraseña tiene que incluir al menos un número.';
  if (!/[^A-Za-z0-9]/.test(pass)) return 'La contraseña tiene que incluir al menos un símbolo (ej: !@#$%&).';
  return null;
}

function chequearRequisitosPassword() {
  const pass = document.getElementById('f-password').value;
  const marcar = (id, cumple) => {
    const li = document.getElementById(id);
    li.classList.toggle('ok', cumple);
    li.querySelector('.mark').textContent = cumple ? '✓' : '○';
  };
  marcar('req-len', pass.length > 6);
  marcar('req-letra', /[A-Za-z]/.test(pass));
  marcar('req-num', /[0-9]/.test(pass));
  marcar('req-sim', /[^A-Za-z0-9]/.test(pass));
}

async function registrar() {
  const btn = document.getElementById('btn-submit');
  const errorBox = document.getElementById('error-box');
  errorBox.style.display = 'none';

  const nombre = document.getElementById('f-nombre').value.trim();
  const telefono = document.getElementById('f-telefono').value.trim();
  const email = document.getElementById('f-email').value.trim();
  const nombre_usuario = document.getElementById('f-usuario').value.trim();
  const password = document.getElementById('f-password').value;
  const password2 = document.getElementById('f-password2').value;
  const direccion_residencia = document.getElementById('f-direccion').value.trim();

  if (!nombre || !email || !nombre_usuario || !telefono || !password || !direccion_residencia) return showError('Completá todos los campos obligatorios.');
  if (nombre_usuario.length < 3) return showError('El nombre de usuario tiene que tener al menos 3 caracteres.');
  if (!usuarioDisponible) return showError('Elegí un nombre de usuario disponible antes de continuar (mirá el chequeo debajo del campo).');
  const errorPassword = validarPassword(password);
  if (errorPassword) return showError(errorPassword);
  if (password !== password2) return showError('Las contraseñas no coinciden.');

  if(!esEmpresa&&!document.getElementById('f-nacimiento').value)return showError('Ingresá tu fecha de nacimiento.');
  const body = { nombre, email, nombre_usuario, telefono, tipo: tipoSeleccionado, password, direccion_residencia };
  const gps=window.registrationLocation?.();if(gps)body.ubicacion_residencia=gps;
  if(!esEmpresa)body.fecha_nacimiento=document.getElementById('f-nacimiento').value;
  if(tipoSeleccionado==='socio'&&document.getElementById('f-referido').value.trim())body.codigo_referido=document.getElementById('f-referido').value.trim().toUpperCase();

  if(esEmpresa){
    body.empresa={razon_social:document.getElementById('f-razon-social').value.trim(),cuit:document.getElementById('f-cuit').value.trim(),domicilio_fiscal:document.getElementById('f-domicilio-fiscal').value.trim(),representante:document.getElementById('f-representante').value.trim(),cargo:document.getElementById('f-cargo').value.trim(),autorizado:document.getElementById('f-empresa-autorizado').checked};
    if(Object.values(body.empresa).some(v=>!v))return showError('Completá los datos de la empresa y confirmá tu autorización.');
    body.empresa.profesionales_matriculados=document.getElementById('f-empresa-matriculados').checked;
    if(!body.empresa.profesionales_matriculados)return showError('Confirmá la declaración sobre las matrículas de tu equipo.');
  }
  if (tipoSeleccionado === 'socio') {
    const dni = campoPrestador('f-dni').value.trim();
    let especialidad = campoPrestador('f-especialidad').value;
    if(!esEmpresa){try{body.especialidades_detalle=especialidadesDelSocio();especialidad=body.especialidades_detalle.map(r=>r.especialidad).join(', ');}catch(e){return showError(e.message);}}
    const experiencia = campoPrestador('f-experiencia').value.trim();
    const matricula = esEmpresa?'':campoPrestador('f-matricula').value.trim();
    const matricula_organismo = esEmpresa?'':campoPrestador('f-matricula-organismo').value.trim();
    const direccion_trabajo = campoPrestador('f-direccion-trabajo').value.trim();
    if (!dni || !especialidad || !experiencia) return showError(esEmpresa?'Completá los datos obligatorios de servicios y documentación de la empresa.':'Completá todos los campos obligatorios para socios.');
    if (!esEmpresa && RUBROS_MATRICULA_OBLIGATORIA[especialidad] && (!matricula || !matricula_organismo)) {
      return showError(`${especialidad} exige matrícula habilitante: completá el número y el organismo que te la otorgó.`);
    }

    const archivoDni = campoPrestador('f-dni-foto').files[0];
    const archivoPerfil = campoPrestador('f-foto-perfil').files[0];
    if (!archivoDni) return showError(esEmpresa?'Subí el DNI del responsable de la empresa (frente).':'Subí una foto de tu DNI (frente).');
    if (!archivoPerfil) return showError(esEmpresa?'Subí el logo de la empresa.':'Subí una foto de perfil donde se te vea la cara.');

    const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
    const TAMANO_MAX = 8 * 1024 * 1024; // 8MB
    for (const [archivo, etiqueta] of [[archivoDni, 'La foto de DNI'], [archivoPerfil, 'La foto de perfil']]) {
      if (!TIPOS_PERMITIDOS.includes(archivo.type)) return showError(`${etiqueta} tiene que ser una imagen (JPG, PNG o WEBP).`);
      if (archivo.size > TAMANO_MAX) return showError(`${etiqueta} pesa más de 8MB. Subí una versión más liviana.`);
    }

    let dni_foto, foto_perfil;
    try {
      const [dataUrlDni, dataUrlPerfil] = await Promise.all([leerArchivoComoDataURL(archivoDni), leerArchivoComoDataURL(archivoPerfil)]);
      dni_foto = { data: dataUrlDni.split(',')[1], mime: archivoDni.type };
      foto_perfil = { data: dataUrlPerfil.split(',')[1], mime: archivoPerfil.type };
    } catch (e) {
      return showError('No pudimos leer las fotos. Probá subirlas de nuevo.');
    }

    Object.assign(body, { dni, especialidad, experiencia, matricula, matricula_organismo, direccion_trabajo, dni_foto, foto_perfil });
    if(!esEmpresa){
      const archivo=document.getElementById('f-documento-fiscal').files[0];
      if(actualizarRequisitoArca()&&!archivo)return showError('Subí la constancia de inscripción en ARCA: es obligatoria para las especialidades que exigen matrícula.');
      if(archivo){
        if(!['application/pdf',...TIPOS_PERMITIDOS].includes(archivo.type)||archivo.size>TAMANO_MAX)return showError('Documento fiscal: subí un PDF o imagen de hasta 8 MB.');
        try{const data=await leerArchivoComoDataURL(archivo);body.documento_fiscal={data:data.split(',')[1],mime:archivo.type};}catch(e){return showError('No pudimos leer el documento fiscal.');}
      }
    }
  }

  btn.disabled = true;
  btn.textContent = 'Registrando...';

  try {
    const r = await Chamba.response(`${BACKEND}/api/usuarios/registro`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await r.json();
    if (!r.ok) return showError(data.error || 'Error al registrar.');

    document.getElementById('form-content').style.display = 'none';
    if(data.aviso)Chamba.notice(data.aviso);
    emailRegistrado = email;
    document.getElementById('verif-email-destino').textContent = email;
    document.getElementById('verificar-box').style.display = 'block';
    iniciarTimerReenvio();
  } catch (e) {
    showError(e.message||'No se pudo conectar al servidor. Intentá de nuevo.');
  } finally {
    btn.disabled = false;
    btn.textContent = tipoSeleccionado === 'cliente' ? 'Crear cuenta' : 'Enviar solicitud';
  }
}

function iniciarTimerReenvio() {
  clearInterval(timerReenvio);
  let restante = 60;
  const timerEl = document.getElementById('verif-reenviar-timer');
  const btn = document.getElementById('btn-reenviar-codigo');
  btn.style.display = 'none';
  timerEl.textContent = `Podés pedir un código nuevo en ${restante}s`;
  timerReenvio = setInterval(() => {
    restante--;
    if (restante <= 0) {
      clearInterval(timerReenvio);
      timerEl.textContent = '';
      btn.style.display = 'inline';
    } else {
      timerEl.textContent = `Podés pedir un código nuevo en ${restante}s`;
    }
  }, 1000);
}

async function confirmarCodigoRegistro() {
  const codigo = document.getElementById('verif-codigo').value.trim();
  const errorBox = document.getElementById('verif-error-box');
  errorBox.style.display = 'none';
  if (!codigo) { errorBox.textContent = 'Ingresá el código que te mandamos.'; errorBox.style.display = 'block'; return; }
  const btn = document.getElementById('btn-verif');
  btn.disabled = true; btn.textContent = 'Confirmando...';
  try {
    const r = await Chamba.response(`${BACKEND}/api/verificar-codigo`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailRegistrado, codigo, tipo: 'registro' })
    });
    const data = await r.json();
    if (!r.ok) { errorBox.textContent = data.error || 'Código incorrecto.'; errorBox.style.display = 'block'; return; }
    clearInterval(timerReenvio);
    document.getElementById('verificar-box').style.display = 'none';
    const box = document.getElementById('success-box');
    box.style.display = 'block';
    if (tipoSeleccionado === 'cliente') {
      document.getElementById('success-title').textContent = '¡Bienvenido a ChamBA!';
      document.getElementById('success-msg').textContent = 'Confirmamos tu email. Ya podés iniciar sesión y pedir servicios.';
    } else {
      document.getElementById('success-title').textContent = '¡Email confirmado!';
      document.getElementById('success-msg').textContent = 'Tu cuenta profesional está en revisión. Mientras tanto, ya podés iniciar sesión y pedir servicios. Te avisaremos por email cuando termine la revisión.';
    }
  } catch (e) {
    errorBox.textContent = 'No se pudo conectar al servidor. Intentá de nuevo.'; errorBox.style.display = 'block';
  } finally {
    btn.disabled = false; btn.textContent = 'Confirmar';
  }
}

async function reenviarCodigoRegistro() {
  const btn = document.getElementById('btn-reenviar-codigo');
  btn.disabled = true;
  try {
    await Chamba.response(`${BACKEND}/api/enviar-codigo`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailRegistrado, tipo: 'registro' })
    });
    iniciarTimerReenvio();
  } finally {
    btn.disabled = false;
  }
}

// ── Sugerencias de dirección (autocompletar, como Google Maps/PedidosYa) ──
const _timersBusqueda = {};
let _sugerenciasCache = [];

function onBuscarDireccion(input, boxId) {
  clearTimeout(_timersBusqueda[boxId]);
  const box = document.getElementById(boxId);
  const texto = input.value;
  if (!texto || texto.trim().length < 3) { box.classList.remove('open'); return; }
  _timersBusqueda[boxId] = setTimeout(async () => {
    try {
      const r = await Chamba.response(`${BACKEND}/api/geocodificar-buscar?q=${encodeURIComponent(texto)}`);
      const data = await r.json();
      _sugerenciasCache = Array.isArray(data) ? data : [];
      if (!_sugerenciasCache.length) {
        box.innerHTML = Chamba.html('<div class="sugerencia-item" style="color:var(--text-soft)">No encontramos direcciones. Probá con calle, número y ciudad.</div>');
        box.classList.add('open');
        return;
      }
      box.innerHTML = Chamba.html(_sugerenciasCache.map((s, i) => `<div class="sugerencia-item" ${Chamba.bind("click",function(event){elegirSugerencia(`${input.id}`,`${boxId}`,(i))})}><span>📍</span><span>${Chamba.escape(s.display_name)}</span></div>`).join(''));
      box.classList.add('open');
    } catch(e) {}
  }, 400);
}

function elegirSugerencia(inputId, boxId, i) {
  const s = _sugerenciasCache[i];
  if (!s) return;
  document.getElementById(inputId).value = s.display_name;
  document.getElementById(boxId).classList.remove('open');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.form-group[style*="position:relative"]')) document.querySelectorAll('.sugerencias-box').forEach(b => b.classList.remove('open'));
});

function showError(msg) {
  const box = document.getElementById('error-box');
  box.textContent = msg;
  box.style.display = 'block';
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  document.getElementById('btn-submit').disabled = false;
}

(async () => {
  try {
    const r = await Chamba.response(BACKEND + '/api/especialidades');
    const especialidades = await r.json();
    const select = document.getElementById('f-especialidad');
    if (Array.isArray(especialidades)) {
      catalogoEspecialidades=especialidades;
      select.innerHTML = Chamba.html('<option value="">Elegí una especialidad</option>' +
        especialidades.filter(e => e.activa).map(e => `<option>${Chamba.escape(e.nombre)}</option>`).join(''));
      document.getElementById('empresa-f-especialidad').innerHTML=select.innerHTML;
    }
  } catch(e) {}
})();

document.getElementById('tipo-empresa').addEventListener('click',()=>selectTipo('empresa'));
if(new URLSearchParams(window.location.search).get('tipo')==='empresa')selectTipo('empresa');

document.querySelector('#empresa-servicios .address-search').addEventListener('click',()=>onBuscarDireccion(document.getElementById('empresa-f-direccion-trabajo'),'empresa-f-direccion-trabajo-sugerencias'));

document.getElementById('agregar-especialidad').addEventListener('click',agregarEspecialidad);

(()=>{const field=document.getElementById('f-referido');const code=new URLSearchParams(location.search).get('ref')||'';if(/^RF[A-F0-9]{16}$/i.test(code))field.value=code.toUpperCase();})();

document.getElementById('f-nacimiento').max=new Date().toLocaleDateString('en-CA',{timeZone:'America/Argentina/Buenos_Aires'});
