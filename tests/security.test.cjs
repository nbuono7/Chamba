const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const request=require('supertest');
const jwt=require('jsonwebtoken');
const source=fs.readFileSync(require('node:path').join(__dirname,'../server.js'),'utf8');
const client={id:'11111111-1111-4111-8111-111111111111',tipo:'cliente'},partner={id:'22222222-2222-4222-8222-222222222222',tipo:'socio'},stranger={id:'33333333-3333-4333-8333-333333333333',tipo:'cliente'},job='44444444-4444-4444-8444-444444444444';
function harness(responses=[],current){
 const calls=[];const storageCalls=[];let activeUser;
 const sandbox={console,Buffer,AbortSignal,mockFetch:async(...args)=>{storageCalls.push(args);return {ok:true,json:async()=>({signedURL:"/storage/v1/object/sign/test"})};},setInterval(){},setTimeout,clearTimeout,module:{exports:{}},process:{env:{JWT_SECRET:'test-secret'},on(){}},
 require(name){if(name==='./lib/ai.cjs')return require('../lib/ai.cjs');if(name==='./lib/email-preferences.cjs')return require('../lib/email-preferences.cjs');if(name==='./lib/changa-copy.cjs')return require('../lib/changa-copy.cjs');if(name==='./lib/private-records.cjs')return require('../lib/private-records.cjs');if(name==='./instrument')return {};if(name==='@sentry/node')return {setupExpressErrorHandler(){}};if(name==='./emailService')return new Proxy({},{get:()=>async()=>{}});return require(name);},
 mockSb:async(...args)=>{if(args[0].includes('&select=id,tipo,email,nombre,estado,email_verificado,session_version,especialidad'))return current instanceof Error?Promise.reject(current):[current||{...activeUser,estado:'aprobado',email_verificado:true,session_version:0}];calls.push(args);const out=responses.shift();if(out instanceof Error)throw out;return out||[];}};
 const a=source.indexOf('const sb = async'),b=source.indexOf('function signToken',a);
 vm.runInNewContext((source.slice(0,a)+'const sb=mockSb;\n'+source.slice(b)).replace(/^const fetch = async .*$/m,'const fetch=mockFetch;'),sandbox);
 return {calls,storageCalls,async request(verb,path,user,body,rawToken){activeUser=user;let r=request(sandbox.module.exports)[verb](path);if(user)r=r.set('Authorization','Bearer '+jwt.sign({mfa:user.tipo==='admin',...user,sv:0},'test-secret',{expiresIn:'7d'}));if(rawToken)r=r.set('Authorization','Bearer '+rawToken);if(body)r=r.send(body);return r;}};
}
const chat={usuario_id:client.id,profesional_id:partner.id,chat_habilitado:true,revision:2};
test('chat denies anonymous and unrelated users without reading messages',async()=>{
 for(const user of [null,stranger]){const h=harness([[chat]]);const r=await h.request('get','/api/mensajes/'+job,user);assert.equal(r.status,user?403:401);assert.ok(h.calls.every(c=>!c[0].startsWith('mensajes')));}
});
test('both participants can read enabled chat, scoped to its current assignment',async()=>{
 for(const user of [client,partner])for(const enabled of [true,false]){const h=harness([[{...chat,chat_habilitado:enabled}],[{contenido:'hola'}]]);const r=await h.request('get','/api/mensajes/'+job,user);assert.equal(r.status,enabled?200:403);if(enabled){assert.equal(r.body[0].contenido,'hola');assert.match(h.calls[1][0],/revision=eq.2/);}}
});
test('registration rejects privileged roles without database access',async()=>{
 for(const tipo of ['admin','other',undefined]){const h=harness();const r=await h.request('post','/api/usuarios/registro',null,{tipo,nombre:'Test',email:'test@example.invalid'});assert.equal(r.status,400);assert.equal(h.calls.length,0);}
});
test('profile cannot change privileges, balances or password',async()=>{
 for(const field of ['tipo','estado','saldo_disponible','saldo_bloqueado','password_hash','email_verificado']){const h=harness();const r=await h.request('patch','/api/usuarios/'+client.id,client,{[field]:'bad'});assert.equal(r.status,403);assert.equal(h.calls.length,0);}
});
test('profile editing works and omits password hashes',async()=>{
 const h=harness([[client],[{...client,nombre:'Nuevo',password_hash:'secret'}]]);const r=await h.request('patch','/api/usuarios/'+client.id,client,{nombre:'Nuevo',telefono:'123'});assert.equal(r.status,200);assert.equal(r.body[0].nombre,'Nuevo');assert.equal(r.body[0].password_hash,undefined);
});
test('users and license requests are scoped to caller; admins retain access',async()=>{
 for(const path of ['/api/usuarios','/api/solicitudes-matricula'])for(const user of [client,{...stranger,tipo:'admin'}]){const h=harness();const r=await h.request('get',path+'?socio_id='+partner.id,user);assert.equal(r.status,200);assert.equal(h.calls[0][0].includes('eq.'+client.id),user.tipo!=='admin');}
});
test('suspension, changed sessions and changed roles revoke old tokens',async()=>{
 for(const patch of [{estado:'suspendido'},{session_version:1},{tipo:'admin'}]){const h=harness([],{...client,estado:'aprobado',email_verificado:true,session_version:0,...patch});assert.equal((await h.request('get','/api/usuarios',client)).status,401);assert.equal(h.calls.length,0);}
});
test('temporary database failure does not report an expired session',async()=>{
 const h=harness([],Object.assign(Error('offline'),{status:503}));assert.equal((await h.request('get','/api/usuarios',client)).status,503);
});
test('pedido patch cannot assign partner, payment, code or balances',async()=>{
 for(const data of [{profesional_id:partner.id},{estado_pago:'pagado'},{codigo_verificacion:'1234'},{estado:'completado'},{estado:'cancelado',dinero_liberado:true}]){const h=harness();assert.equal((await h.request('patch','/api/pedidos/'+job,client,data)).status,403);assert.equal(h.calls.length,0);}
});
test('pedido creation uses owned location and ignores privileged input',async()=>{
 const loc='55555555-5555-4555-8555-555555555555';const h=harness([[{id:loc}],[{id:loc,direccion:'Dirección',lat:-34,lng:-58}],[]]);
 const r=await h.request('post','/api/pedidos',client,{servicio:'Fletes',ubicacion_id:loc,descripcion:'Mudanza',estado:'completado',profesional_id:partner.id,codigo_verificacion:'1234',dinero_liberado:true});
 assert.equal(r.status,200);const payload=h.calls.find(c=>c[1]==='POST')[2];assert.equal(payload.estado,'nuevo');assert.equal(payload.usuario_id,client.id);for(const k of ['profesional_id','codigo_verificacion','dinero_liberado'])assert.equal(payload[k],undefined);
});
test('malformed IDs and anonymous AI requests are rejected before data access',async()=>{
 const h=harness();assert.equal((await h.request('get','/api/mensajes/not-a-uuid',client)).status,400);assert.equal((await h.request('post','/api/analizar',null,{})).status,401);assert.equal(h.calls.length,0);
});
test('assigned partner never receives completion code',async()=>{
 const h=harness([[{...chat,id:job,estado:'en_proceso',codigo_verificacion:'1234'}],[],[]]);const r=await h.request('get','/api/pedidos',partner);assert.equal(r.status,200);assert.equal(r.body[0].codigo_verificacion,undefined);
});
test('chat pages return the latest 50 messages in chronological order with bounded database reads',async()=>{
 const rows=Array.from({length:51},(_,i)=>({id:`77777777-7777-4777-8777-${String(100-i).padStart(12,'0')}`,created_at:'2026-11-01T12:00:00.123456+00:00',contenido:String(100-i)}));
 const h=harness([[chat],rows]),r=await h.request('get','/api/mensajes/'+job+'?page=true',client);
 assert.equal(r.status,200);assert.equal(r.body.messages.length,50);assert.equal(r.body.messages[0].contenido,'51');assert.equal(r.body.messages.at(-1).contenido,'100');
 assert.ok(r.body.next_before);assert.match(h.calls[1][0],/limit=51/);assert.match(h.calls[1][0],/revision=eq.2/);
 const cursor=JSON.parse(Buffer.from(r.body.next_before,'base64url').toString());assert.equal(cursor.at,rows[0].created_at);assert.equal(cursor.revision,2);
 const next=harness([[chat],[]]);assert.equal((await next.request('get','/api/mensajes/'+job+'?page=true&before='+r.body.next_before,partner)).status,200);
 assert.match(next.calls[1][0],/created_at\.lt\./);assert.match(next.calls[1][0],/id\.lt\./);
});
test('chat can poll and page timestamps without timezone from the production messages table',async()=>{
 for(const at of ['2026-12-04T00:38:17.809237','2026-12-04T00:38:17']) {
  const row={id:job,created_at:at,contenido:'Mensaje guardado'};
  const first=harness([[chat],[row]]);
  const page=await first.request('get','/api/mensajes/'+job+'?page=true',client);
  assert.equal(page.status,200);
  for(const direction of ['after','before']) {
   const next=harness([[chat],[row]]);
   const result=await next.request('get','/api/mensajes/'+job+'?page=true&'+direction+'='+page.body.latest,partner);
   assert.equal(result.status,200);
   assert.equal(result.body.messages[0].contenido,row.contenido);
   assert.ok(next.calls[1][0].includes(encodeURIComponent(at)));
  }
 }
});
test('chat rejects malformed cursors and resets cursors from a previous assignment',async()=>{
 for(const cursor of ['invalid',Buffer.from(JSON.stringify({at:'2026-01-01)or(true)',id:job,revision:2})).toString('base64url')]){
  const h=harness([[chat]]);assert.equal((await h.request('get','/api/mensajes/'+job+'?page=true&after='+cursor,client)).status,400);assert.equal(h.calls.length,1);
 }
 const cursor=Buffer.from(JSON.stringify({at:'2026-11-01T12:00:00Z',id:job,revision:1})).toString('base64url'),h=harness([[chat]]);
 const r=await h.request('get','/api/mensajes/'+job+'?page=true&after='+cursor,client);assert.equal(r.status,200);assert.equal(r.body.reset,true);assert.equal(h.calls.length,1);
});

test('limited sessions can consult their wallet but cannot operate normal marketplace routes',async()=>{
 const current={...client,estado:'baja',email_verificado:true,session_version:0};
 let h=harness([[current]],current);let r=await h.request('get','/api/custodia/me',{...client,scope:'limited'});assert.equal(r.status,200);
 for(const [verb,path] of [['get','/api/usuarios'],['post','/api/pedidos'],['get','/api/mensajes/'+job]]){h=harness([],current);r=await h.request(verb,path,{...client,scope:'limited'},{});assert.equal(r.status,403);assert.equal(h.calls.length,0);}
});
test('claim detail denies strangers before reading private attachments or identity',async()=>{
 const h=harness([[{id:job,creado_por:client.id,contra_id:partner.id,pedido_id:job}]]);const r=await h.request('get','/api/reclamos/'+job,stranger);assert.equal(r.status,404);assert.equal(h.calls.length,1);
});
test('inactive administrators cannot use limited sessions to read all claims or platform balances',async()=>{
 for(const estado of ['suspendido','baja'])for(const path of ['/api/reclamos','/api/reclamos/'+job,'/api/saldo','/api/custodia/trabajos']){
  const admin={...stranger,tipo:'admin',scope:'limited'};
  const h=harness([],{...admin,estado,email_verificado:true,session_version:0});
  const r=await h.request('get',path,admin);
  assert.equal(r.status,403);assert.equal(h.calls.length,0);
 }
});
test('claim upload rejects PDFs and invalid MIME before storage or writes',async()=>{
 const h=harness();const r=await h.request('post','/api/reclamos',client,{pedido_id:job,tipo:'dinero',descripcion:'Prueba',request_id:job,adjuntos:[{mime:'application/pdf',data:'JVBERi0='}]});assert.equal(r.status,400);assert.equal(h.calls.length,0);
});
test('new claim takes actor from live session and only whitelists business fields',async()=>{
 const h=harness([[],{id:job}]);const r=await h.request('post','/api/reclamos',client,{pedido_id:job,tipo:'dinero',descripcion:'Prueba',request_id:job,p_actor:partner.id,estado:'finalizado',comision:0});assert.equal(r.status,200);const call=h.calls.find(c=>c[0]==='rpc/chamba_claim');assert.equal(call[2].p_actor,client.id);assert.equal(call[2].p_data.estado,undefined);assert.equal(call[2].p_data.comision,undefined);
});
test('withdrawal requires password reauthentication and no financial RPC is called on failure',async()=>{
 const h=harness([[{password_hash:require('bcryptjs').hashSync('correct-password',4)}]]);const r=await h.request('post','/api/saldo/retirar',client,{password:'wrong',request_id:job,centavos:100,destino:'Test',motivo:'Test'});assert.equal(r.status,403);assert.ok(h.calls.every(c=>!c[0].startsWith('rpc/')));
});
test('deleting an account now calls logical deactivation and requires a reason',async()=>{
 const admin={...stranger,tipo:'admin'};let h=harness();let r=await h.request('delete','/api/usuarios/'+client.id,admin,{});assert.equal(r.status,400);assert.equal(h.calls.length,0);
 h=harness([{ok:true}]);r=await h.request('delete','/api/usuarios/'+client.id,admin,{motivo:'Conducta comprobada'});assert.equal(r.status,200);assert.equal(h.calls[0][0],'rpc/chamba_account');assert.equal(h.calls[0][2].p_state,'baja');
});
test('notification worker is inaccessible without its server secret',async()=>{const h=harness();const r=await h.request('post','/api/internal/notificaciones',client,{});assert.equal(r.status,401);assert.equal(h.calls.length,0);});

test('admin sessions without second factor and challenge tokens cannot access APIs',async()=>{
 for(const user of [{...stranger,tipo:'admin',mfa:false},{...stranger,tipo:'admin',scope:'admin_challenge'}]){
  const h=harness();const r=await h.request('get','/api/usuarios',user);assert.equal(r.status,401);assert.equal(h.calls.length,0);
 }
});
test('admin passwordless code issuance and verification cannot bypass second factor',async()=>{
 const admin={...stranger,tipo:'admin',email:'admin@example.invalid',estado:'aprobado',email_verificado:true};
 let h=harness([[admin]]);let r=await h.request('post','/api/enviar-codigo',null,{identificador:admin.email,tipo:'login'});assert.equal(r.status,403);assert.equal(h.calls.length,1);
 for(const challenge of [undefined,'forged',jwt.sign({id:admin.id,email:admin.email,sv:0,scope:'full'},'test-secret')]){
  h=harness([[admin]]);r=await h.request('post','/api/verificar-codigo',null,{email:admin.email,codigo:'123456',tipo:'login',challenge});assert.equal(r.status,401);assert.equal(h.calls.length,1);
 }
});
test('admin password and challenge-bound email code produce a short-lived verified session',async()=>{
 const admin={...stranger,tipo:'admin',email:'admin@example.invalid',estado:'aprobado',email_verificado:true,password_hash:await require('bcryptjs').hash('Example123!',4)};
 const h=harness([[admin],{ok:true}]);const r=await h.request('post','/api/usuarios/login',null,{identificador:admin.email,password:'Example123!'});
 assert.equal(r.status,200);assert.equal(r.body.requires_mfa,true);assert.equal(r.body.token,undefined);assert.equal(r.body.usuario,undefined);
 const challenge=jwt.verify(r.body.challenge,'test-secret');assert.equal(challenge.scope,'admin_challenge');assert.equal(challenge.exp-challenge.iat,600);
 const v=harness([[admin],{ok:true}]);const result=await v.request('post','/api/verificar-codigo',null,{email:admin.email,codigo:'123456',tipo:'login',challenge:r.body.challenge});
 assert.equal(result.status,200);const session=jwt.verify(result.body.token,'test-secret');assert.equal(session.mfa,true);assert.equal(session.exp-session.iat,3600);assert.equal(result.body.usuario.password_hash,undefined);
 assert.equal(v.calls[1][2].p_hash,require('node:crypto').createHash('sha256').update(challenge.nonce+':123456').digest('hex'));
});

test('company registration rejects forged roles, malformed CUIT and missing authorization before writes',async()=>{
 const base={nombre:'Empresa Test',email:'company@example.invalid',tipo:'socio',dni:'12345678',empresa:{razon_social:'Empresa Test SA',cuit:'30-12345678-1',representante:'Ana Test',cargo:'Titular',domicilio_fiscal:'Calle Test 123',autorizado:true,profesionales_matriculados:true}};
 for(const change of [{tipo:'cliente'},{empresa:{...base.empresa,cuit:'123'}},{empresa:{...base.empresa,autorizado:false}},{empresa:[]},{dni:''}]){
  const h=harness();const r=await h.request('post','/api/usuarios/registro',null,{...base,...change});assert.equal(r.status,400);assert.equal(h.calls.length,0);
 }
 const h=harness([[{id:client.id}]]);const r=await h.request('post','/api/usuarios/registro',null,base);assert.equal(r.status,409);assert.match(h.calls[0][0],/30123456781/);
});
test('company identity cannot be rewritten through profile editing',async()=>{
 const h=harness();assert.equal((await h.request('patch','/api/usuarios/'+partner.id,partner,{empresa:{cuit:'forged'}})).status,403);assert.equal(h.calls.length,0);
});
test('registration rejects invalid per-specialty licenses and fiscal documents before database access',async()=>{
 const base={nombre:'Test',email:'test@example.invalid',tipo:'socio'};
 for(const patch of [
  {especialidades_detalle:[]},
  {especialidades_detalle:[{especialidad:'Gas'}]},
  {especialidades_detalle:[{especialidad:'Fletes'},{especialidad:'Fletes'}]},
  {especialidades_detalle:[{especialidad:'Gas, Electricidad',matricula:'123',organismo:'Test'}]},
  {tipo:'cliente',especialidades_detalle:[{especialidad:'Fletes'}]},
  {documento_fiscal:{data:'bm90IGEgcGRm',mime:'application/pdf'}},
  {tipo:'cliente',documento_fiscal:{data:'JVBERi0=',mime:'application/pdf'}}
 ]){const h=harness();assert.equal((await h.request('post','/api/usuarios/registro',null,{...base,...patch})).status,400);assert.equal(h.calls.length,0);}
});
test('private registration documents are admin-only and cannot be overwritten in profile',async()=>{
 for(const user of [client,partner,stranger]){const h=harness();assert.equal((await h.request('get','/api/usuarios/'+partner.id+'/fotos-verificacion',user)).status,403);assert.equal(h.calls.length,0);}
 for(const field of ['documento_fiscal_path','especialidades_detalle']){const h=harness();assert.equal((await h.request('patch','/api/usuarios/'+partner.id,partner,{[field]:'forged'})).status,403);}
});

test('verified pending professionals log in and act only as customers',async()=>{
 const pending={...partner,estado:'pendiente',email_verificado:true,session_version:0,email:'review@example.invalid',password_hash:await require('bcryptjs').hash('Example123!',4)};
 const login=harness([[pending]]);const signed=await login.request('post','/api/usuarios/login',null,{identificador:pending.email,password:'Example123!'});
 assert.equal(signed.status,200);assert.equal(signed.body.usuario.estado,'pendiente');assert.equal(signed.body.usuario.tipo,'socio');
 const h=harness([[],[],[]],pending);const r=await h.request('get','/api/pedidos',partner);assert.equal(r.status,200);assert.match(h.calls[0][0],new RegExp('&usuario_id=eq.'+partner.id));assert.ok(!h.calls[0][0].includes('estado.eq.nuevo'));
 for(const [url,body] of [['/api/ofertas',{pedido_id:job,precio_ofertado:5000}],['/api/ofertas/'+job+'/acordar',{}],['/api/pedidos/'+job+'/verificar-codigo',{codigo:'1234'}]]){
  const blocked=harness([],pending);assert.equal((await blocked.request('post',url,partner,body)).status,403);assert.equal(blocked.calls.length,0);
 }
 const unverified=harness([],{...pending,email_verificado:false});assert.equal((await unverified.request('get','/api/pedidos',partner)).status,401);
 const admin=harness([],{...pending,tipo:'admin'});assert.equal((await admin.request('get','/api/pedidos',{...partner,tipo:'admin'})).status,401);
});

test('completed conversations remain readable only to participants with sending marked read-only',async()=>{
 for(const user of [client,partner]){
  const h=harness([[{...chat,estado:'completado',codigo_usado:true,chat_habilitado:false}],[{id:job,contenido:'Historial',created_at:'2026-11-01T12:00:00Z'}]]);
  const r=await h.request('get','/api/mensajes/'+job+'?page=true',user);assert.equal(r.status,200);assert.equal(r.body.read_only,true);assert.equal(r.body.messages[0].contenido,'Historial');
 }
 const h=harness([[{...chat,estado:'completado',chat_habilitado:false}]]);assert.equal((await h.request('get','/api/mensajes/'+job,stranger)).status,403);assert.equal(h.calls.length,1);
});

test('competitor prices use only the authenticated actor and delegate eligibility to the database',async()=>{const h=harness([[{precio_ofertado:1500,estado:'pendiente',propia:false}]]);const r=await h.request('get','/api/pedidos/'+job+'/ofertas-competencia',partner);assert.equal(r.status,200);assert.equal(h.calls[0][0],'rpc/chamba_competitor_offers');assert.equal(h.calls[0][2].p_actor,partner.id);assert.equal(h.calls[0][2].p_job,job);const denied=harness([new Error('no')]);assert.equal((await denied.request('get','/api/pedidos/'+job+'/ofertas-competencia',stranger)).status,403);});

test('editable avatar is scoped to caller and never replaces verification evidence',async()=>{
 const h=harness([[{id:client.id}]]);
 const jpeg=Buffer.from([255,216,255,224,0,0,0,0]).toString('base64');
 const r=await h.request('post','/api/perfil/foto',client,{foto:{data:jpeg,mime:'image/jpeg'}});
 assert.equal(r.status,200);assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'usuarios?id=eq.'+client.id);
 assert.deepEqual(Object.keys(h.calls[0][2]),['avatar_path']);assert.ok(h.calls[0][2].avatar_path.startsWith('avatares/'+client.id+'/'));
 const read=harness([[{avatar_path:'own.jpg',foto_perfil_path:'verification.jpg'}]]);assert.equal((await read.request('get','/api/perfil/foto',client)).status,200);assert.ok(read.calls[0][0].includes(client.id));assert.ok(read.storageCalls[0][0].endsWith('/own.jpg'));
});
test('avatar rejects anonymous callers, forged owners and nonimages before writes',async()=>{
 for(const body of [{foto:{data:'not-an-image',mime:'image/jpeg'}},{foto:{data:'JVBERi0=',mime:'application/pdf'}},{usuario_id:partner.id,foto:{data:'abc',mime:'image/jpeg'}}]){
  const h=harness();assert.equal((await h.request('post','/api/perfil/foto',client,body)).status,400);assert.equal(h.calls.length,0);assert.equal(h.storageCalls.length,0);
 }
 const h=harness();assert.equal((await h.request('post','/api/perfil/foto',null,{})).status,401);
 assert.equal((await h.request('patch','/api/usuarios/'+client.id,client,{avatar_path:'other-account.jpg'})).status,403);
});

test('conversation list is participant scoped and includes archived completed work',async()=>{
 const h=harness([[{id:job,usuario_id:client.id,profesional_id:partner.id,estado:'completado',revision:2}],[{id:partner.id,nombre:'Profesional'}]]);
 const r=await h.request('get','/api/conversaciones',client);assert.equal(r.status,200);assert.match(h.calls[0][0],/or=\(usuario_id.eq./);assert.ok(h.calls[0][0].includes(client.id));assert.ok(!h.calls[0][0].includes('oculto_cliente'));assert.equal(r.body[0].interlocutor_nombre,'Profesional');
});
test('request photos reject invalid files before any storage or database access',async()=>{
 for(const fotos of [Array(5).fill({}),[{mime:'application/pdf',data:'JVBERi0='}],[{mime:'image/jpeg',data:'not-image'}]]){
  const h=harness();assert.equal((await h.request('post','/api/pedidos',client,{fotos})).status,400);assert.equal(h.calls.length,0);assert.equal(h.storageCalls.length,0);
 }
});
test('request photos are private, owned by request creator and only signed for eligible viewers',async()=>{
 const image={data:Buffer.from([255,216,255,0]).toString('base64'),mime:'image/jpeg'};
 const h=harness([[{id:job}],[{id:job,direccion:'Casa',lat:0,lng:0}],[{id:job}]]);
 const r=await h.request('post','/api/pedidos',client,{servicio:'Fletes',ubicacion_id:job,descripcion:'Prueba con foto',fotos:[image]});assert.equal(r.status,200);
 const body=h.calls.find(c=>c[1]==='POST')[2];assert.equal(body.fotos_paths.length,1);assert.ok(body.fotos_paths[0].startsWith('pedidos/'+client.id+'/'));assert.equal(body.fotos,undefined);
 const denied=harness([[{usuario_id:client.id,profesional_id:partner.id,fotos_paths:['private.jpg']}],new Error('not eligible')]);assert.equal((await denied.request('get','/api/pedidos/'+job+'/fotos',stranger)).status,403);assert.equal(denied.storageCalls.length,0);
 const allowed=harness([[{usuario_id:client.id,profesional_id:partner.id,fotos_paths:['private.jpg']}],[]]);assert.equal((await allowed.request('get','/api/pedidos/'+job+'/fotos',partner)).status,200);assert.equal(allowed.storageCalls.length,1);
});

test('customer and provider sessions remain valid beyond seven days and are stored per device',async()=>{
 for(const tipo of ['cliente','socio']){
  const u={...client,tipo,email:'session@example.invalid',estado:'aprobado',email_verificado:true,session_version:0,password_hash:await require('bcryptjs').hash('Example123!',4)};
  const h=harness([[u],[]]);const r=await h.request('post','/api/usuarios/login',null,{identificador:u.email,password:'Example123!'});
  assert.equal(r.status,200);const claims=jwt.verify(r.body.token,'test-secret',{clockTimestamp:Math.floor(Date.now()/1000)+365*86400});
  assert.equal(claims.exp,undefined);assert.ok(claims.sid);assert.equal(h.calls[1][0],'usuario_sesiones');assert.equal(h.calls[1][2].usuario_id,u.id);
  const alive=harness([[{id:claims.sid}],[]]);assert.equal((await alive.request('get','/api/usuarios',u,null,r.body.token)).status,200);
  const closed=harness([[]]);assert.equal((await closed.request('get','/api/usuarios',u,null,r.body.token)).status,401);
  const changed=harness([],{...u,session_version:1});assert.equal((await changed.request('get','/api/usuarios',u,null,r.body.token)).status,401);
 }
});
test('logout revokes only the current persistent session and upgrade preserves pending provider identity',async()=>{
 const sid='55555555-5555-4555-8555-555555555555';
 const token=jwt.sign({...client,sv:0,sid},'test-secret');
 const h=harness([[{id:sid}],[]]);const r=await h.request('post','/api/usuarios/logout',client,{},token);
 assert.equal(r.status,200);assert.equal(h.calls[1][1],'PATCH');assert.match(h.calls[1][0],new RegExp('id=eq.'+sid+'&usuario_id=eq.'+client.id));assert.ok(h.calls[1][2].revocada_at);
 const pending={...partner,estado:'pendiente',email_verificado:true,session_version:0};
 const upgrade=harness([[]],pending);const result=await upgrade.request('post','/api/usuarios/sesion',partner,{});
 assert.equal(result.status,200);assert.equal(jwt.verify(result.body.token,'test-secret').tipo,'socio');
});
test('session database outages do not invalidate saved credentials and legacy tokens retain expiration',async()=>{
 const sid='55555555-5555-4555-8555-555555555555';
 const token=jwt.sign({...client,sv:0,sid},'test-secret');
 const h=harness([Object.assign(Error('unavailable'),{status:503})]);assert.equal((await h.request('get','/api/usuarios',client,null,token)).status,503);
 const expired=jwt.sign({...client,sv:0},'test-secret',{expiresIn:-1});assert.equal((await harness().request('get','/api/usuarios',client,null,expired)).status,401);
});

test('promotion simulator is admin-only and rejects discounts above 13 before database access',async()=>{
 for(const user of [null,client,partner]){const h=harness();assert.ok([401,403].includes((await h.request('post','/api/admin/promociones/simular',user,{total_centavos:10000000,porcentaje:13})).status));assert.equal(h.calls.length,0);}
 for(const porcentaje of [0,14,100,'13',1.5]){const h=harness();assert.equal((await h.request('post','/api/admin/promociones/simular',{...stranger,tipo:'admin'},{total_centavos:10000000,porcentaje})).status,400);assert.equal(h.calls.length,0);}
 const h=harness([{simulacion:true}]);const r=await h.request('post','/api/admin/promociones/simular',{...stranger,tipo:'admin'},{total_centavos:10000000,porcentaje:13,credito_centavos:3000000,permitir_fondos_propios:true});assert.equal(r.status,200);assert.deepEqual(h.calls[0].slice(0,2),['rpc/chamba_promo_preview','POST']);assert.equal(h.calls[0][2].permitir_fondos_propios,undefined);
});

test('campaign management rejects non-admins and scopes benefit queries to authenticated identity',async()=>{
 for(const path of ['/api/admin/promociones','/api/admin/promociones/personas']){const h=harness();assert.equal((await h.request('get',path,client)).status,403);assert.equal(h.calls.length,0);}
 const h=harness([[],[],[]]);const r=await h.request('get','/api/promociones?usuario_id='+partner.id,client);assert.equal(r.status,200);assert.ok(h.calls.every(c=>c[0].includes('usuario_id=eq.'+client.id)));assert.ok(h.calls.every(c=>!c[0].includes('motivo_privado')));
 const q=harness([{}]);await q.request('post','/api/ofertas/'+job+'/cotizar-pago',client,{codigo:'AA123',p_actor:partner.id,porcentaje:100});assert.equal(q.calls[0][2].p_actor,client.id);assert.equal(q.calls[0][2].porcentaje,undefined);
});
test('campaign creation rejects 14% and arbitrary lifecycle actions',async()=>{
 const admin={...stranger,tipo:'admin'},h=harness();assert.equal((await h.request('post','/api/admin/promociones',admin,{request_id:job,porcentaje:14})).status,400);assert.equal(h.calls.length,0);
 assert.equal((await h.request('post','/api/admin/promociones/'+job+'/depositar',admin,{})).status,400);assert.equal(h.calls.length,0);
});

test('private registries reject all roles and other admins before reading private data',async()=>{
 for(const u of [null,client,partner,{...stranger,tipo:'admin'}])for(const path of ['/api/privado/personas','/api/privado/trabajos?formato=csv','/api/privado/trabajos?formato=xlsx','/api/privado/reclamos','/api/privado/personas/'+client.id+'/documentos']){
 const h=harness();const r=await h.request('get',path,u);assert.equal(r.status,u?403:401);assert.equal(h.calls.length,0);}
});
test('owner registry paginates, uses explicit projections and records access',async()=>{
 const owner={id:require('../lib/private-records.cjs').OWNER_ID,tipo:'admin'};
 const h=harness([[{id:client.id,nombre:'Persona'}],[],[]]);const r=await h.request('get','/api/privado/personas?pagina=2',owner);
 assert.equal(r.status,200);assert.equal(r.body.rows[0].nombre,'Persona');assert.match(h.calls[0][0],/limit=51&offset=50/);assert.doesNotMatch(h.calls[0][0],/password|codigo|select=\*/);assert.equal(h.calls.at(-1)[0],'auditoria');assert.equal(r.headers['cache-control'],'no-store');
});
test('private CSV protects formulas and does not include secrets or document URLs',async()=>{
 const owner={id:require('../lib/private-records.cjs').OWNER_ID,tipo:'admin'};
 const h=harness([[{id:client.id,nombre:'=HYPERLINK("https://evil.invalid")',email:'a@example.invalid'}],[],[]]);const r=await h.request('get','/api/privado/personas?formato=csv',owner);
 assert.equal(r.status,200);assert.match(r.headers['content-disposition'],/attachment/);assert.match(r.text,/'=HYPERLINK/);assert.doesNotMatch(r.text,/password_hash|dni_foto_path|signedURL/);assert.equal(h.calls.at(-1)[2].accion,'registro_privado_exportado');
});
test('private job accounting separates paid totals, actual commission and estimated reserve',async()=>{
 const owner={id:require('../lib/private-records.cjs').OWNER_ID,tipo:'admin'};
 const h=harness([[{id:job,usuario_id:client.id,profesional_id:partner.id,precio_cliente:87000}],[{id:client.id,nombre:'Cliente'},{id:partner.id,nombre:'Socio'}],[{pedido_id:job,total:8700000,comision:500000,pagado_at:'2026-12-01T00:00:00Z',codigo_at:'2026-12-01T03:30:00Z',configuracion:{promocion:{reserva_centavos:500000,descuento_centavos:1300000}}}],[{pedido_id:job,origen:'custodia',destino:'comisiones',centavos:500000}],[]]);
 const r=await h.request('get','/api/privado/trabajos',owner);assert.equal(r.status,200);const row=r.body.rows[0];assert.equal(row.pagado_centavos,8700000);assert.equal(row.comision_cobrada_centavos,500000);assert.equal(row.horas_hasta_codigo,3.5);assert.match(row.costo_procesador_real,/simulados/);assert.match(h.calls.find(c=>c[0].startsWith('custodias'))[0],/order=pedido_id.asc/);
});
test('private documents sign only stored paths for ten minutes and log before signing',async()=>{
 const owner={id:require('../lib/private-records.cjs').OWNER_ID,tipo:'admin'};const h=harness([[{dni_foto_path:'private/path'}],[]]);const r=await h.request('get','/api/privado/personas/'+client.id+'/documentos',owner);assert.equal(r.status,200);assert.equal(r.body.vence_en_segundos,600);assert.equal(JSON.parse(h.storageCalls[0][1].body).expiresIn,600);assert.equal(h.calls.at(-1)[2].accion,'registro_privado_documentos');
});
test('private registry rejects unknown datasets and malformed paging or dates',async()=>{
 const owner={id:require('../lib/private-records.cjs').OWNER_ID,tipo:'admin'};for(const path of ['personas?pagina=-1','personas?desde=bad','personas?pagina=1.5']){const h=harness();assert.equal((await h.request('get','/api/privado/'+path,owner)).status,400);assert.equal(h.calls.length,0);}const h=harness();assert.equal((await h.request('get','/api/privado/passwords',owner)).status,404);
});

test('referral summary uses authenticated identity and rejects anonymous callers',async()=>{
 const h=harness([{disponible_centavos:0,invitaciones:[]}]);const r=await h.request('get','/api/referidos?usuario_id='+stranger.id,partner);assert.equal(r.status,200);assert.equal(h.calls[0][2].p_actor,partner.id);assert.equal((await harness().request('get','/api/referidos',null)).status,401);
});
test('referral campaign API rejects customer rewards and out-of-range credit or quota',async()=>{
 const admin={...stranger,tipo:'admin'};const base={request_id:job,destinatario:'socio',porcentaje:1,minimo_centavos:0,mensaje:'Invitación',motivo_privado:'Test',inicio:'2026-12-01',fin:'2027-01-01',usuarios:[],filtros:{},bono_referido_centavos:3000000,max_referidos:1};
 for(const patch of [{destinatario:'cliente'},{max_referidos:0},{max_referidos:101},{bono_referido_centavos:-1},{bono_referido_centavos:100000001}]){const h=harness();assert.equal((await h.request('post','/api/admin/promociones',admin,{...base,...patch})).status,400);assert.equal(h.calls.length,0);}
 const h=harness([{}]);assert.equal((await h.request('post','/api/admin/promociones',admin,base)).status,200);assert.equal(h.calls[0][2].p_data.bono_referido_centavos,3000000);
});
test('registration rejects client referral and malformed tokens before uploading',async()=>{
 for(const body of [{tipo:'cliente',codigo_referido:'RF1234567890ABCDEF'},{tipo:'socio',codigo_referido:'bad'},{tipo:'socio',codigo_referido:{}}]){const h=harness();const r=await h.request('post','/api/usuarios/registro',null,{...body,nombre:'Prueba',email:'prueba@example.invalid'});assert.equal(r.status,400);assert.equal(h.storageCalls.length,0);assert.equal(h.calls.length,0);}
});
test('message acknowledgements only update own notices for received messages in this assignment',async()=>{
 const id='55555555-5555-4555-8555-555555555555';
 const denied=harness([[chat]]);assert.equal((await denied.request('post','/api/mensajes/'+job+'/leidos',stranger,{ids:[id]})).status,403);assert.equal(denied.calls.length,1);
 const h=harness([[chat],[{id}],[]]);assert.equal((await h.request('post','/api/mensajes/'+job+'/leidos',client,{ids:[id]})).status,200);
 assert.match(h.calls[1][0],/revision=eq.2/);assert.ok(h.calls[1][0].includes('autor_id=neq.'+client.id));assert.ok(h.calls[2][0].includes('usuario_id=eq.'+client.id));assert.ok(h.calls[2][0].includes('clave=in.(mensaje:'+id+')'));assert.match(h.calls[2][0],/leida_at=is.null/);
 const empty=harness([[chat],[]]);assert.equal((await empty.request('post','/api/mensajes/'+job+'/leidos',client,{ids:[id]})).status,200);assert.equal(empty.calls.length,2);
 const invalid=harness();assert.equal((await invalid.request('post','/api/mensajes/'+job+'/leidos',client,{ids:['unsafe)']})).status,400);assert.equal(invalid.calls.length,0);
});
test('notification detail is owner scoped and provides structured navigation without private key',async()=>{
 const h=harness([[{id:job,clave:'mensaje:internal',pedido_id:job,titulo:'Aviso'}]]);const r=await h.request('get','/api/notificaciones/'+job,client);assert.equal(r.status,200);assert.equal(r.body.destino,'chat');assert.equal(r.body.clave,undefined);assert.ok(h.calls[0][0].includes('usuario_id=eq.'+client.id));
 const absent=harness([[]]);assert.equal((await absent.request('get','/api/notificaciones/'+job,stranger)).status,404);
});
test('marketing unsubscribe GET is read-only and signed POST updates only marketing',async()=>{
 const email='test@example.invalid';const signature=require('../lib/email-preferences.cjs').signature(client.id,email,'test-secret');const url='/api/correos/baja?usuario='+client.id+'&token='+signature;
 const read=harness([[{email}]]);assert.equal((await read.request('get',url)).status,200);assert.equal(read.calls.length,1);
 const write=harness([[{email}],[]]);assert.equal((await write.request('post',url)).status,200);assert.equal(write.calls[1][2].promociones,false);assert.equal(write.calls[1][2].usuario_id,client.id);assert.match(write.calls[1][3].Prefer,/merge-duplicates/);
 const invalid=harness([[{email}]]);assert.equal((await invalid.request('post',url+'bad')).status,400);assert.equal(invalid.calls.length,1);
});
test('email preferences require login and reject non-booleans',async()=>{
 assert.equal((await harness().request('get','/api/preferencias/correos')).status,401);
 assert.equal((await harness().request('post','/api/preferencias/correos',client,{promociones:'true'})).status,400);
 const h=harness([[]]);assert.equal((await h.request('get','/api/preferencias/correos',client)).body.promociones,false);
});
