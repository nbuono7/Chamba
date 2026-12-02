/* Shared notices only: deadlines and money transitions are enforced by PostgreSQL. */
window.Custodia=(()=>{
 const base='https://chamba-backend-vurx.onrender.com',esc=v=>Chamba.escape(v);
 const money=c=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(Number(c)/100);
 const date=v=>v?new Date(v).toLocaleString('es-AR'): '—';
 const labels={pendiente_codigo:'Pendiente de código',retenido:'Retenido',en_disputa:'En disputa',disponible:'Disponible',devuelto:'Saldo a favor del Cliente',repartido:'Repartido'};
 function countdown(v){const ms=new Date(v)-Date.now();if(ms<=0)return 'Plazo cumplido; procesando la actualización';const m=Math.ceil(ms/60000);return `${Math.floor(m/1440)}d ${Math.floor(m%1440/60)}h ${m%60}min`;}
 function card(e){const deadline=e.estado==='pendiente_codigo'?e.codigo_hasta:e.estado==='retenido'?e.reclamo_hasta:null;
 return `<strong>${esc(labels[e.estado]||e.estado)}</strong> · Total ${esc(money(e.total))}${deadline?`<p>Hasta ${esc(date(deadline))} · <span data-deadline="${esc(deadline)}">${esc(countdown(deadline))}</span></p>`:''}<p>${esc(e.estado==='pendiente_codigo'?'Pago confirmado. Entregá e ingresá el código al terminar el trabajo. Si vence el plazo sin código, el total vuelve al Cliente sin comisión.':e.estado==='retenido'?'Si hubo algún problema, el Cliente puede reclamar durante estas 48 horas corridas. Sin reclamo, el saldo neto queda disponible para el Socio.':e.estado==='en_disputa'?'El dinero sigue congelado hasta que administración resuelva. La antigüedad del reclamo no lo libera.':'Consultá los movimientos en Saldo.')}</p>`;
 }
 async function confirmPayment(price,offerId){
 const current=await Chamba.api(base,'/api/custodia/config');
 if(document.querySelector('.custodia-dialog'))return null;
 const c={codigo_dias:current.codigo_dias,retencion_horas:current.retencion_horas,comision_bps:current.comision_bps,minimo_centavos:current.minimo_centavos};
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='custodia-dialog';
  d.innerHTML=Chamba.html(`<h2>Confirmar pago simulado</h2><p>Valor del trabajo: <strong>${esc(money(price*100))}</strong></p><label>Código de descuento (opcional)<input data-code maxlength="12" autocomplete="off"></label><button type="button" data-apply>Aplicar / actualizar</button><p data-quote role="status">Consultando importe…</p><p>El importe pagado queda en custodia. El Socio tiene ${esc(c.codigo_dias)} días corridos para ingresar el código al finalizar el trabajo. Sin código se devuelve exactamente lo pagado, sin convertir el descuento en saldo.</p><p>Después del código tenés ${esc(c.retencion_horas)} horas corridas para reclamar. Un reclamo congela el dinero hasta su resolución. La comisión total base es ${esc(c.comision_bps/100)}%, mínimo ${esc(money(c.minimo_centavos))}; los beneficios reducen la comisión efectiva. En una resolución se distribuye la comisión efectiva registrada entre las partes.</p><label><input type="checkbox" data-check> Leí y acepto estas condiciones.</label><div><button type="button" data-cancel>Volver</button> <button type="button" data-accept disabled>Confirmar pago simulado</button></div>`);
  document.body.append(d);
  const input=d.querySelector('[data-code]'),check=d.querySelector('[data-check]'),ok=d.querySelector('[data-accept]'),status=d.querySelector('[data-quote]');let quote=null,seq=0,alive=true;
  const invalidate=()=>{seq++;quote=null;check.checked=false;ok.disabled=true;status.textContent='Aplicá el código o actualizá el importe antes de confirmar.';};
  input.addEventListener('input',invalidate);check.addEventListener('change',()=>ok.disabled=!check.checked||!quote);
  async function update(){const version=++seq,code=input.value.trim().toUpperCase();quote=null;check.checked=false;ok.disabled=true;status.textContent='Verificando…';try{const q=await Chamba.api(base,'/api/ofertas/'+offerId+'/cotizar-pago','POST',{codigo:code});if(!alive||version!==seq)return;quote=q;status.textContent='Descuento: '+money(q.descuento_centavos)+' · Pagás: '+money(q.pagar_centavos);if(q.bruto_centavos!==Math.round(price*100)){quote=null;status.textContent='El precio cambió. Cerrá esta ventana y actualizá las ofertas.';}}catch(e){if(alive&&version===seq)status.textContent=e.message;}}
  const end=v=>{alive=false;d.close();d.remove();resolve(v);};
  d.querySelector('[data-apply]').addEventListener('click',()=>void update());
  ok.addEventListener('click',()=>{if(check.checked&&quote)end({precio_esperado:price,condiciones:c,acepto_aviso:true,aviso_version:'custodia-v2',codigo_promocional:input.value.trim().toUpperCase(),promo_revision:quote.revision});});
  d.querySelector('[data-cancel]').addEventListener('click',()=>end(null));d.addEventListener('cancel',e=>{e.preventDefault();end(null);});d.showModal();void update();
 });}
 function tick(){document.querySelectorAll('[data-deadline]').forEach(el=>el.textContent=countdown(el.dataset.deadline));}
 async function notices(){
 if(!localStorage.getItem('chamba_token'))return;
 const user=JSON.parse(localStorage.getItem('chamba_user')||'{}');
 if(['baja','suspendido'].includes(user.estado)&&!location.pathname.startsWith('/reclamos')){location.replace('/reclamos');return;}
 const main=document.querySelector('main,.main');if(!main)return;
 let box=document.getElementById('custodia-resumen');if(!box){box=document.createElement('aside');box.id='custodia-resumen';box.className='custodia-resumen';main.prepend(box);}
 try{
 const [jobs,notes]=await Promise.all([Chamba.api(base,'/api/custodia/trabajos'),Chamba.api(base,'/api/notificaciones')]);
 const active=jobs.filter(j=>j.custodia&&!j.custodia.liquidado_at);
 box.innerHTML=Chamba.html(`<a href="/reclamos">Reclamos y saldo${notes.filter(n=>!n.leida_at).length?' · '+notes.filter(n=>!n.leida_at).length+' avisos':''}</a>${active.slice(0,5).map(j=>`<details ${active.length===1?'open':''}><summary>${esc(j.servicio)} · ${esc(labels[j.custodia.estado])}</summary>${card(j.custodia)}<a href="/reclamos?pedido=${esc(j.id)}">Ver trabajo y reclamos</a></details>`).join('')}`);
 }catch{box.textContent='No pudimos actualizar la custodia. Abrí Reclamos y saldo para volver a intentar.';const a=document.createElement('a');a.href='/reclamos';a.textContent='Abrir';box.append(a);}
 }
 if(/\/panel-(cliente|socio)|\/admin/.test(location.pathname)){document.addEventListener('DOMContentLoaded',notices);setInterval(()=>{if(!document.hidden)notices();},60000);}
 setInterval(tick,30000);return {money,date,card,labels,confirmPayment,tick};
})();
