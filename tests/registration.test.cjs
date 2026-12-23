const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),request=require('supertest');
const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
const photo={data:Buffer.from([255,216,255,0]).toString('base64'),mime:'image/jpeg'},pdf={data:Buffer.from('%PDF-1.7\nSynthetic test').toString('base64'),mime:'application/pdf'};
function harness(){const writes=[],uploads=[];const sandbox={Buffer,AbortSignal,console:{log(){},warn(){},error(){}},setInterval(){},setTimeout,clearTimeout,module:{exports:{}},process:{env:{JWT_SECRET:'test-secret',SUPABASE_URL:'https://test.invalid'},on(){}},require(name){if(name==='./lib/ai.cjs')return require('../lib/ai.cjs');if(name==='./lib/email-preferences.cjs')return require('../lib/email-preferences.cjs');if(name==='./lib/changa-copy.cjs')return require('../lib/changa-copy.cjs');if(name==='./lib/private-records.cjs')return require('../lib/private-records.cjs');if(name==='./instrument')return {};if(name==='@sentry/node')return {setupExpressErrorHandler(){}};if(name==='./emailService')return new Proxy({},{get:()=>async()=>{}});return require(name);},mockFetch:async(url,opts={})=>{const u=new URL(url);let body=[];if(u.pathname.includes('/storage/'))uploads.push({url,...opts});else if(opts.method==='POST'){writes.push({url,body:JSON.parse(opts.body)});body={};}else if(u.pathname.endsWith('/especialidades'))body=['Fletes','Gas','Electricidad','Técnico en PC','Técnico en refrigeración/Aire acondicionado'].map(nombre=>({nombre}));return {ok:true,status:200,json:async()=>body};}};
 vm.runInNewContext(source.replace(/^const fetch = async .*$/m,'const fetch=mockFetch;'),sandbox);vm.runInNewContext("geocodificar=async()=>({lat:-34,lng:-58,zona:'Test'});",sandbox);
 return {writes,uploads,send:body=>request(sandbox.module.exports).post('/api/usuarios/registro').send({fecha_nacimiento:'2000-01-01',nombre:'Synthetic',email:'test@example.invalid',nombre_usuario:'synthetic',password:'Testing123!',tipo:'socio',dni:'12345678',experiencia:'2',direccion_residencia:'Synthetic Street',dni_foto:photo,foto_perfil:photo,...body})};}
test('registration persists every specialty and a private required ARCA document in one transaction',async()=>{
 for(const fiscal of [pdf]){const h=harness(),rows=[{especialidad:'Fletes'},{especialidad:'Gas',matricula:'G123',organismo:'Gas Test'},{especialidad:'Electricidad',matricula:'E456',organismo:'Electric Test'}];
 const r=await h.send({especialidad:'forged',especialidades_detalle:rows,...(fiscal?{documento_fiscal:fiscal}:{})});assert.equal(r.status,200);
 const user=h.writes.find(x=>x.url.endsWith('/rpc/chamba_register')).body.p_user;assert.equal(user.especialidad,'Fletes, Gas, Electricidad');assert.equal(user.especialidades_detalle[1].matricula,'G123');assert.equal(user.especialidades_detalle[2].matricula,'E456');assert.equal(user.estado,'pendiente');assert.equal(h.uploads.length,fiscal?3:2);
 if(fiscal){assert.match(user.documento_fiscal_path,/\.pdf$/);assert.ok(h.uploads.every(x=>x.url.includes('/identificaciones/')));}else assert.equal(user.documento_fiscal_path,undefined);
 }
});
test('company requires team declaration and registers without individual license or fiscal document',async()=>{
 const company={razon_social:'Synthetic SA',cuit:'30123456781',representante:'Test Person',cargo:'Titular',domicilio_fiscal:'Synthetic Street',autorizado:true};
 for(const val of [false,undefined,'true']){const h=harness();assert.equal((await h.send({empresa:{...company,profesionales_matriculados:val},especialidad:'Gas'})).status,400);assert.equal(h.writes.length,0);}
 const h=harness();assert.equal((await h.send({empresa:{...company,profesionales_matriculados:true},especialidad:'Gas',matricula:'ignored'})).status,200);
 const u=h.writes.find(x=>x.url.endsWith('/rpc/chamba_register')).body.p_user;assert.equal(u.matricula,null);assert.equal(u.empresa.profesionales_matriculados,true);assert.ok(u.empresa.declaracion_matriculas_at);assert.equal(u.especialidades_detalle,null);assert.equal(u.estado,'pendiente');
});

test('ARCA is required for any regulated independent specialty, including legacy requests',async()=>{
 for(const specialty of ['Gas','Plomería','Electricidad'])for(const detailed of [true,false]){
  const h=harness(),body=detailed?{especialidades_detalle:[{especialidad:'Fletes'},{especialidad:specialty,matricula:'TEST',organismo:'Test'}]}:{especialidad:specialty,matricula:'TEST',matricula_organismo:'Test'};
  const r=await h.send(body);assert.equal(r.status,400);assert.match(r.body.error,/ARCA/);assert.equal(h.writes.length,0);assert.equal(h.uploads.length,0);
 }
 for(const fiscal of [undefined,pdf]){const h=harness();assert.equal((await h.send({especialidad:'Fletes',...(fiscal?{documento_fiscal:fiscal}:{})})).status,200);}
});
test('birth dates reject missing, impossible and future dates; personal signup persists a real leap date',async()=>{
 for(const value of [undefined,'','2000-02-30','2001-02-29','2999-01-01','01/02/2000','1899-12-31']){const h=harness();const r=await h.send({tipo:'cliente',fecha_nacimiento:value});assert.equal(r.status,400);assert.match(r.body.error,/nacimiento/);assert.equal(h.uploads.length,0);assert.equal(h.writes.length,0);}
 const h=harness();assert.equal((await h.send({tipo:'cliente',fecha_nacimiento:'2000-02-29'})).status,200);assert.equal(h.writes.find(x=>x.url.endsWith('/rpc/chamba_register')).body.p_user.fecha_nacimiento,'2000-02-29');
});
test('registration keeps confirmed GPS coordinates for unmapped addresses and rejects invalid coordinates',async()=>{
 const h=harness();const gps={lat:-39.5,lng:-62.7,accuracy:30};const r=await h.send({tipo:'cliente',ubicacion_residencia:gps});assert.equal(r.status,200);const loc=h.writes.find(x=>x.url.endsWith('/rpc/chamba_register')).body.p_locations[0];assert.equal(loc.lat,gps.lat);assert.equal(loc.lng,gps.lng);
 for(const bad of [{...gps,lat:0},{...gps,accuracy:500},{...gps,lng:'-62.7'},null])assert.equal((await harness().send({tipo:'cliente',ubicacion_residencia:bad})).status,400);
});

test('PC and refrigeration accept independent and company registration pending review',async()=>{
 for(const especialidad of ['Técnico en PC','Técnico en refrigeración/Aire acondicionado'])for(const empresa of [null,{razon_social:'Synthetic SA',cuit:'30123456781',representante:'Test Person',cargo:'Titular',domicilio_fiscal:'Synthetic Street',autorizado:true,profesionales_matriculados:true}]){
  const h=harness();const r=await h.send({especialidad,...(empresa?{empresa}:{especialidades_detalle:[{especialidad}]})});assert.equal(r.status,200,JSON.stringify(r.body));
  const u=h.writes.find(x=>x.url.endsWith('/rpc/chamba_register')).body.p_user;
  assert.equal(u.especialidad,especialidad);assert.equal(u.estado,'pendiente');assert.equal(Boolean(u.empresa),Boolean(empresa));
 }
});
