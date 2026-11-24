const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..');
const uuid='11111111-1111-4111-8111-111111111111';
async function page(name,options={}){
 const errors=[],calls=[];const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>{if(!e.message.includes('navigation'))errors.push(e.message);});
 const html=fs.readFileSync(path.join(root,name+'.html'),'utf8');
 const dom=new JSDOM(html,{url:'https://chamba-vert.vercel.app/'+name,runScripts:'dangerously',virtualConsole,beforeParse(w){
  w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.matchMedia=()=>({matches:true});w.setInterval=()=>0;
  w.fetch=async(url,opts)=>{calls.push({url,opts});let data=[];
   if(url.includes('/api/usuarios'))data=[{id:uuid,nombre:'Persona de prueba',tipo:name==='admin'?'admin':name.includes('socio')?'socio':'cliente',email:'test@example.invalid',especialidad:'Fletes, Limpieza',nombre_usuario:'persona',estado:'aprobado'}];
   if(url.includes('/api/especialidades'))data=[{nombre:'Fletes',activa:true},{nombre:'Limpieza',activa:true}];
   if(url.includes('/api/config'))data={comision_pct:13,piso_comision:1000,precio_minimo:1001};
   if(options.respond)data=options.respond(url,opts,data);
   return {ok:true,status:200,json:async()=>data};
  };
  w.localStorage.setItem('chamba_token','test');w.localStorage.setItem('chamba_user',JSON.stringify({id:uuid,nombre:'Persona de prueba',email:'test@example.invalid',tipo:name==='admin'?'admin':name.includes('socio')?'socio':'cliente',especialidad:'Fletes'}));
  if(options.draft)w.sessionStorage.setItem('chamba_request_draft',JSON.stringify(options.draft));
 }});
 const w=dom.window;
 // External assets are evaluated locally, without fetching analytics or any service.
 for(const script of [...w.document.querySelectorAll('script[src]')]){
  const src=script.getAttribute('src');if(/^https?:/.test(src))continue;
  const el=w.document.createElement('script');el.textContent=fs.readFileSync(path.join(root,src.replace(/^\//,'')),'utf8');w.document.head.append(el);
 }
 await new Promise(r=>setTimeout(r,80));
 return {dom,w,errors,calls,close:()=>w.close()};
}
for(const name of ['index','login','registro','restablecer-password','solicitar-socio','solicitar-matricula','panel-cliente','panel-socio','admin'])test(name+' boots with external scripts and no inline handlers',async()=>{
 const h=await page(name);try{
  assert.deepEqual(h.errors,[]);assert.equal(h.w.document.querySelectorAll('[onclick],[oninput],[onchange],[onkeydown]').length,0);
  const ids=[...h.w.document.querySelectorAll('[id]')].map(x=>x.id);assert.equal(new Set(ids).size,ids.length,'duplicate element IDs');
 }finally{h.close();}
});
for(const name of ['panel-cliente','panel-socio'])test(name+' restores Hub service and description',async()=>{
 const h=await page(name,{draft:{servicio:'Fletes',descripcion:'Mudanza de prueba'}});try{const prefix=name==='panel-socio'?'cli-':'';assert.equal(h.w.document.getElementById(prefix+'p-servicio').value,'Fletes');assert.equal(h.w.document.getElementById(prefix+'p-desc').value,'Mudanza de prueba');assert.deepEqual(h.errors,[]);}finally{h.close();}
});
test('user text cannot become executable HTML; generated buttons still work',async()=>{
 const h=await page('panel-cliente');try{
  const {w}=h;const payload=`<img src=x onerror="window.hacked=1"><a href="javascript:alert(1)">test</a>`;
  const box=w.document.createElement('div');w.document.body.append(box);box.innerHTML=w.Chamba.html(`<div>${w.Chamba.escape(payload)}</div>`);
  assert.equal(box.textContent,payload);assert.equal(box.querySelector('img'),null);
  box.innerHTML=w.Chamba.html(payload);assert.equal(box.querySelector('[onerror],[href^="javascript:"]'),null);
  let clicks=0;box.innerHTML=w.Chamba.html(`<button ${w.Chamba.bind('click',()=>clicks++)}>OK</button>`);await Promise.resolve();box.firstChild.click();assert.equal(clicks,1);
 }finally{h.close();}
});
test('chat draft remains after network failure and clears only after confirmation',async()=>{
 const h=await page('panel-cliente');try{
  const {w}=h;const job='22222222-2222-4222-8222-222222222222';const input=w.document.createElement('input');input.id='chat-in-'+job;input.value='Mensaje sin enviar';w.document.body.append(input);
  w.fetch=async()=>{throw Error('offline');};await assert.rejects(w.enviarMsg(job));assert.equal(input.value,'Mensaje sin enviar');
  let retry;w.fetch=async(url,opts)=>{retry=opts?.body?JSON.parse(opts.body).client_message_id:retry;return {ok:true,status:200,json:async()=>[]};};await w.enviarMsg(job);assert.equal(input.value,'');assert.match(retry,/^[a-f0-9-]{36}$/);
 }finally{h.close();}
});
module.exports={page};

test('chat loads older pages without duplicates and preserves reading position through panel redraws',async()=>{
 const h=await page('panel-cliente');try{
  const {w}=h,job='88888888-8888-4888-8888-888888888888',user={id:uuid};
  function box(){const el=w.document.createElement('div');el.id='chat-'+job;Object.defineProperty(el,'scrollHeight',{get:()=>el.querySelectorAll('.chat-msg').length*100});Object.defineProperty(el,'clientHeight',{get:()=>100});w.document.body.append(el);return el;}
  let el=box();const calls=[],msg=id=>({id,autor_id:uuid,autor:'Persona',contenido:'Mensaje '+id});
  const responses=[{messages:[msg('3'),msg('4'),msg('5')],revision:2,next_before:'older',latest:'latest'},
   {messages:[msg('6')],revision:2,next_before:null,latest:'latest6'},
   {messages:[],revision:2,next_before:null,latest:null},
   {messages:[msg('1'),msg('2'),msg('3')],revision:2,next_before:null,latest:'unused'}];
  const api=async path=>{calls.push(path);return responses.shift();};
  await w.Chamba.chat(job,api,user,'cliente');assert.equal(el.querySelectorAll('.chat-msg').length,3);assert.ok(el.querySelector('button'));
  el.scrollTop=40;el.dispatchEvent(new w.Event('scroll'));
  await w.Chamba.chat(job,api,user,'cliente');assert.equal(el.scrollTop,40);assert.ok(calls[1].endsWith('&after=latest'));
  el.remove();el=box();await w.Chamba.chat(job,api,user,'cliente');assert.equal(el.scrollTop,40);assert.equal(el.querySelectorAll('.chat-msg').length,4);
  await w.Chamba.chat(job,api,user,'cliente',true);assert.ok(calls[3].endsWith('&before=older'));assert.equal(el.querySelectorAll('.chat-msg').length,6);assert.equal(el.scrollTop,240);assert.equal(el.querySelector('button'),null);
 }finally{h.close();}
});

test('chat replaces cached messages after assignment changes',async()=>{
 const h=await page('panel-cliente');try{
  const {w}=h,job='99999999-9999-4999-8999-999999999999';const el=w.document.createElement('div');el.id='chat-'+job;w.document.body.append(el);
  const responses=[{messages:[{id:'old',contenido:'Conversación anterior'}],revision:1,next_before:null,latest:'oldcursor'},
   {messages:[],revision:2,reset:true},
   {messages:[{id:'new',contenido:'Nueva conversación'}],revision:2,next_before:'newolder',latest:'newcursor'}];
  const api=async()=>responses.shift();await w.Chamba.chat(job,api,{id:uuid},'cliente');await w.Chamba.chat(job,api,{id:uuid},'cliente');
  assert.ok(!el.textContent.includes('Conversación anterior'));assert.ok(el.textContent.includes('Nueva conversación'));assert.ok(el.querySelector('button'));
 }finally{h.close();}
});

for(const name of ['panel-cliente','panel-socio','admin'])test(name+' renders populated jobs, forum and hostile text safely',async()=>{
 const hostile=`<img src=x onerror="window.hacked=1">O'Connor`;
 const socio='22222222-2222-4222-8222-222222222222';
 const jobs=['nuevo','en_proceso','completado','cancelado'].map((estado,i)=>({id:`44444444-4444-4444-8444-44444444444${i}`,usuario_id:name==='panel-socio'?socio:uuid,profesional_id:name==='panel-socio'?uuid:socio,servicio:'Fletes',descripcion:hostile,estado,created_at:new Date().toISOString(),chat_habilitado:true,estado_pago:estado==='completado'?'liberado':'pagado',precio_cliente:10000,precio_socio:8700,comision:1300,codigo_verificacion:'1234',calificado:false}));
 const offers=jobs.map((p,i)=>({id:`66666666-6666-4666-8666-66666666666${i}`,pedido_id:p.id,socio_id:socio,socio_nombre:hostile,estado:'pendiente',ultima_oferta_de:'socio',precio_ofertado:10000,precio_neto:8700,especialidad:'Fletes'}));
 const h=await page(name,{respond(url,opts,fallback){if(url.includes('/api/pedidos'))return jobs;if(url.includes('/api/ofertas'))return offers;if(url.includes('/api/mensajes'))return [{autor:hostile,autor_id:socio,rol:'socio',contenido:hostile}];if(url.includes('/api/foro'))return [{id:socio,autor_nombre:hostile,autor_tipo:'socio',titulo:hostile,contenido:hostile,created_at:new Date().toISOString()}];return fallback;}});
 try{
  await h.w.cargarTodo();if(h.w.cargarForo)await h.w.cargarForo();await new Promise(r=>setTimeout(r,30));
  assert.deepEqual(h.errors,[]);assert.equal(h.w.hacked,undefined);assert.equal(h.w.document.querySelector('img[src="x"],[onerror]'),null);
  assert.ok(h.w.document.body.textContent.includes("O'Connor"));
  if(name==='panel-cliente'){
   assert.ok(h.w.document.getElementById('lista-negociacion').textContent.includes('Aceptar'));
   const toggle=[...h.w.document.querySelectorAll('#lista-negociacion button')].find(x=>x.textContent.includes('Contraofer'));
   toggle.click();await Promise.resolve();assert.equal(h.w.document.getElementById('neg-'+offers[0].id).style.display,'block');
  }
 }finally{h.close();}
});
test('admin can review each license, private ARCA document and company declaration before approval',async()=>{
 const companyId='22222222-2222-4222-8222-222222222222';
 const h=await page('admin',{respond(url,opts,fallback){
  if(url.includes('/fotos-verificacion'))return {documento_fiscal_url:'https://example.invalid/private-arca.pdf'};
  if(url.endsWith('/api/usuarios'))return [
   {id:uuid,nombre:'Socio test',tipo:'socio',estado:'pendiente',especialidad:'Gas, Electricidad',especialidades_detalle:[{especialidad:'Gas',matricula:'G-123',organismo:'Gas Test'},{especialidad:'Electricidad',matricula:'E-456',organismo:'Electric Test'}]},
   {id:companyId,nombre:'Empresa test',tipo:'socio',estado:'pendiente',empresa:{razon_social:'Empresa Test SA',cuit:'30123456781',representante:'Ana Test',cargo:'Titular',profesionales_matriculados:true,declaracion_matriculas_at:'2026-11-23T12:00:00Z'}}];
  return fallback;
 }});
 try{
  await h.w.verUsuario(uuid);let modal=h.w.document.getElementById('modal-usuario-content');assert.match(modal.textContent,/G-123/);assert.match(modal.textContent,/E-456/);assert.match(modal.textContent,/Aprobar/);assert.match(modal.textContent,/Rechazar/);assert.equal(modal.querySelector('a[href="https://example.invalid/private-arca.pdf"]').textContent,'Ver constancia de inscripción en ARCA');
  await h.w.verUsuario(companyId);modal=h.w.document.getElementById('modal-usuario-content');assert.match(modal.textContent,/todos sus profesionales cuentan con matrícula/);assert.equal(h.w.document.getElementById('modal-usuario-title').textContent,'Empresa');assert.equal(modal.querySelector('a[href="https://example.invalid/private-arca.pdf"]'),null);assert.deepEqual(h.errors,[]);
 }finally{h.close();}
});
