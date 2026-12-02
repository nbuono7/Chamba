const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {randomUUID:id}=require('node:crypto');const {PGlite}=require('@electric-sql/pglite');const {unaccent}=require('@electric-sql/pglite/contrib/unaccent');
let db;const rpc=async(name,args)=>{try{return (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as data`,args)).rows[0].data;}catch(e){delete e.query;throw e;}};
const row=async(sql,args=[])=> (await db.query(sql,args)).rows[0];
async function person(role='cliente'){const uid=id();await db.query("insert into usuarios(id,nombre,email,tipo,estado,email_verificado,especialidad) values($1,'Test',$2,$3,'aprobado',true,'Fletes')",[uid,uid+'@example.invalid',role]);if(role==='socio')await db.query("insert into ubicaciones(usuario_id,etiqueta,direccion,lat,lng,predeterminada) values($1,'Casa','Test',-34.6,-58.4,true)",[uid]);return uid;}
async function job(price=10000){const cli=await person(),soc=await person('socio'),jid=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,lat,lng) values($1,$2,'Fletes','Test','nuevo',-34.6,-58.4)",[jid,cli]);const offer=await rpc('chamba_job_action',[soc,'offer',jid,{precio:price}]);return {cli,soc,jid,oid:offer.id};}
const pay=j=>rpc('chamba_job_action',[j.cli,'accept',j.oid,{codigo:'1234',acepto_aviso:true,aviso_version:'custodia-v2'}]);
const finish=j=>rpc('chamba_job_action',[j.soc,'finish',j.jid,{codigo:'1234'}]);
const claim=(j,type='dinero',actor=j.cli)=>rpc('chamba_claim',[actor,'create',null,{pedido_id:j.jid,tipo:type,categoria:'incumplimiento',descripcion:'Trabajo con inconvenientes',request_id:id()}]);
const custody=j=>row('select * from custodias where pedido_id=$1',[j.jid]);
const balance=u=>row('select saldo_disponible,saldo_bloqueado from usuarios where id=$1',[u]);
test('custody, disputes, ledger and account lifecycle in PostgreSQL',async t=>{
 db=new PGlite({extensions:{unaccent}});try{
 await db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(__dirname,'constraints.sql'),'utf8'));await db.exec('create extension unaccent;');
 for(const f of fs.readdirSync(path.join(__dirname,'../supabase/migrations')).sort())await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',f),'utf8'));
 await db.exec("insert into especialidades(nombre,activa) values('Fletes',true)");const admin=await person('admin');

 const campaign=async(dest,users,pct=13,filters={},minimum=0)=>{const cid=id();const c=await rpc('chamba_campaign_manage',[admin,'crear',cid,{destinatario:dest,porcentaje:pct,minimo_centavos:minimum,mensaje:'Beneficio de prueba',motivo_privado:'Solo administración',usuarios:users,filtros:filters,inicio:new Date(Date.now()-60000).toISOString(),fin:new Date(Date.now()+86400000).toISOString()}]);return c;};
 const launch=c=>rpc('chamba_campaign_manage',[admin,'lanzar',c.id,{}]);
 const quote=(j,code='')=>rpc('chamba_promo_quote',[j.cli,j.oid,code]);
 const payPromo=async(j,c,q)=>{const cfg=await row('select codigo_dias,retencion_horas,comision_bps,minimo_centavos from chamba_config');return rpc('chamba_accept_promo_quote',[j.cli,j.oid,10000,cfg,'1234',c?.codigo||'',q.revision]);};

 const referralCampaign=async(inviter,max=2)=>{const cid=id();const c=await rpc('chamba_campaign_manage',[admin,'crear',cid,{destinatario:'socio',porcentaje:1,minimo_centavos:0,mensaje:'Invitá a un socio',motivo_privado:'Prueba referidos',usuarios:[inviter],filtros:{},bono_referido_centavos:3000000,max_referidos:max,inicio:new Date(Date.now()-60000).toISOString(),fin:new Date(Date.now()+86400000).toISOString()}]);await launch(c);return {...c,invite:(await rpc('chamba_ref_me',[inviter])).invitaciones.find(x=>x.bono_centavos===3000000).codigo};};
 let dniSerial=46000000;
 const recruit=async(code,dni=String(++dniSerial),tipo='socio')=>{const uid=id();await rpc('chamba_register',[{id:uid,fecha_nacimiento:'2000-01-01',nombre:'Invitado',email:uid+'@example.invalid',tipo,estado:'pendiente',especialidad:'Fletes',dni,codigo_referido:code,nombre_usuario:'u'+uid.replaceAll('-','').slice(0,12)},[{etiqueta:'Casa',direccion:'Test',lat:-34.6,lng:-58.4,tipo:'residencia',predeterminada:true}]]);return uid;};
 const providerJob=async(soc,cli)=>{cli=cli||await person();const jid=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,lat,lng) values($1,$2,'Fletes','Referido','nuevo',-34.6,-58.4)",[jid,cli]);const offer=await rpc('chamba_job_action',[soc,'offer',jid,{precio:10000}]);return {cli,soc,jid,oid:offer.id};};
 const release=async(j)=>{await finish(j);await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);};
 await t.test('referral is attributed atomically and rewards once only after verified approval and released work',async()=>{
  const inviter=await person('socio'),c=await referralCampaign(inviter),newcomer=await recruit(c.invite);
  assert.equal(await rpc('chamba_ref_available',[inviter]),0);await rpc('chamba_ref_award',[]);assert.equal(await rpc('chamba_ref_available',[inviter]),0);
  await assert.rejects(rpc('chamba_campaign_activate',[inviter,c.codigo]),/profesional/);
  await db.query("update usuarios set estado='aprobado',email_verificado=true where id=$1",[newcomer]);
  const j=await providerJob(newcomer);await pay(j);await finish(j);assert.equal(await rpc('chamba_ref_available',[inviter]),0);
  await rpc('chamba_campaign_manage',[admin,'pausar',c.id,{}]);
  await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);await rpc('chamba_ref_award',[]);
  assert.equal(await rpc('chamba_ref_available',[inviter]),3000000);assert.equal(Number((await balance(inviter)).saldo_disponible),0);
  assert.equal((await row("select count(*)::int n from notificaciones where usuario_id=$1 and clave like 'referido:%'",[inviter])).n,1);
  const stats=(await rpc('chamba_campaign_list',[admin])).find(x=>x.id===c.id);assert.equal(stats.referidos.acreditados,1);assert.equal(stats.referidos.credito_otorgado_centavos,3000000);
  const next=await providerJob(inviter),q=await quote(next);assert.equal(q.credito_referidos_centavos,130000);assert.equal(q.comision_centavos,50000);
  await payPromo(next,null,q);await payPromo(next,null,q);assert.equal(await rpc('chamba_ref_available',[inviter]),2870000);
  const me=await rpc('chamba_ref_me',[inviter]);assert.equal(me.reservado_centavos,130000);
  await db.query("update custodias set codigo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[next.jid]);await rpc('chamba_tick',[]);
  assert.equal(await rpc('chamba_ref_available',[inviter]),3000000);assert.equal(Number((await balance(next.cli)).saldo_disponible),10000);
  const k=await providerJob(inviter),cc=await campaign('cliente',[k.cli],13);await launch(cc);const q2=await quote(k,cc.codigo);assert.equal(q2.credito_referidos_centavos,0);await payPromo(k,cc,q2);assert.equal(await rpc('chamba_ref_available',[inviter]),3000000);
  const m=await providerJob(inviter),pc=await campaign('socio',[inviter],5);await launch(pc);await rpc('chamba_campaign_activate',[inviter,pc.codigo]);const q3=await quote(m);assert.equal(q3.credito_referidos_centavos,80000);assert.equal(q3.beneficio_profesional_centavos,130000);await payPromo(m,null,q3);await release(m);
  assert.equal(Number((await row("select descuento from promociones_usos where pedido_id=$1",[m.jid])).descuento),50000);assert.equal((await rpc('chamba_ref_me',[inviter])).utilizado_centavos,80000);
 });

 await t.test('two checkouts cannot overspend the same referral credit or use an outdated revision',async()=>{
  const inviter=await person('socio'),c=await referralCampaign(inviter),u=await recruit(c.invite);await db.query("update usuarios set estado='aprobado',email_verificado=true where id=$1",[u]);const first=await providerJob(u);await pay(first);await release(first);
  await db.query('update referidos_atribuciones set bono_centavos=100000 where invitado_id=$1',[u]);
  const j=await providerJob(inviter),k=await providerJob(inviter),q=await quote(j),other=await quote(k);assert.equal(q.credito_referidos_centavos,100000);await payPromo(j,null,q);
  await assert.rejects(payPromo(k,null,other),/beneficio/);assert.equal(await custody(k),undefined);assert.equal(await rpc('chamba_ref_available',[inviter]),0);
  await payPromo(k,null,await quote(k));assert.equal(Number((await custody(k)).comision),180000);
 });
 await t.test('referrals reject old identities, customer role, invalid or paused codes and enforce signup quota',async()=>{
  const inviter=await person('socio');await db.query('update usuarios set dni=$2 where id=$1',[inviter,'45123456']);const c=await referralCampaign(inviter,1);
  await assert.rejects(recruit(c.invite,'45123456'),/nueva/);await assert.rejects(recruit(c.invite,'45123457','cliente'),/Invitación/);await assert.rejects(recruit('RF0000000000000000'),/Invitación/);
  await rpc('chamba_campaign_manage',[admin,'pausar',c.id,{}]);await assert.rejects(recruit(c.invite),/Invitación/);await rpc('chamba_campaign_manage',[admin,'reactivar',c.id,{}]);
  await recruit(c.invite,'45123458');await assert.rejects(recruit(c.invite,'45123458'),/nueva/);await assert.rejects(recruit(c.invite,'45123459'),/límite/);
  assert.equal((await row("select count(*)::int n from usuarios where dni='45123459'")).n,0);
 });
 await t.test('referrers cannot unlock rewards by hiring their own invitee',async()=>{
  const inviter=await person('socio'),c=await referralCampaign(inviter),u=await recruit(c.invite);await db.query("update usuarios set estado='aprobado',email_verificado=true where id=$1",[u]);const j=await providerJob(u,inviter);await pay(j);await release(j);assert.equal(await rpc('chamba_ref_available',[inviter]),0);
 });
 await t.test('referral data, credits and internal procedures deny direct browser access',async()=>{
  for(const table of ['referidos_config','referidos_invitaciones','referidos_atribuciones','referidos_usos'])assert.equal((await row("select has_table_privilege('authenticated',$1,'SELECT') v",[table])).v,false);
  for(const fn of ['chamba_ref_award()','chamba_ref_reserve(uuid,uuid,bigint)','chamba_ref_me(uuid)'])assert.equal((await row("select has_function_privilege('anon',$1,'EXECUTE') v",[fn])).v,false);
 });

 await t.test('age audiences use stored birth dates and exclude missing dates and companies',async()=>{
  const personId=await person();await db.query("update usuarios set fecha_nacimiento=((clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date-interval '25 years')::date where id=$1",[personId]);
  const c=await campaign('cliente',[personId],10,{edad_min:24,edad_max:26});assert.equal((await rpc('chamba_campaign_manage',[admin,'audiencia',c.id,{}])).cantidad,1);
  const old=await campaign('cliente',[personId],10,{edad_min:30});assert.equal((await rpc('chamba_campaign_manage',[admin,'audiencia',old.id,{}])).cantidad,0);
  const uid=id();await rpc('chamba_register',[{id:uid,nombre:'Birth',email:uid+'@example.invalid',tipo:'cliente',estado:'aprobado',fecha_nacimiento:'2000-02-29'},[]]);assert.equal((await row('select fecha_nacimiento::text dob from usuarios where id=$1',[uid])).dob,'2000-02-29');
  await assert.rejects(rpc('chamba_register',[{id:id(),nombre:'Bad',email:id()+'@example.invalid',tipo:'cliente',estado:'aprobado',fecha_nacimiento:'2001-02-29'},[]]));
 });
 await t.test('campaign discount changes actual payment and commission without reducing provider net',async()=>{
  const j=await job(),c=await campaign('cliente',[j.cli]);await launch(c);const q=await quote(j,c.codigo);
  assert.equal(q.pagar_centavos,870000);assert.equal(q.comision_centavos,50000);assert.equal(q.neto_profesional_centavos,820000);
  await payPromo(j,c,q);await payPromo(j,c,q);
  assert.equal((await row('select count(*)::int n from promociones_usos where pedido_id=$1',[j.jid])).n,1);
  assert.equal(Number((await custody(j)).total),870000);assert.equal(Number((await balance(j.soc)).saldo_bloqueado),8200);
  await finish(j);await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);
  assert.equal(Number((await balance(j.soc)).saldo_disponible),8200);assert.equal((await row('select estado from promociones_usos where pedido_id=$1',[j.jid])).estado,'utilizado');
  const stats=(await rpc('chamba_campaign_list',[admin])).find(x=>x.id===c.id);assert.equal(stats.completados,1);assert.equal(stats.comision_efectiva_centavos,50000);assert.equal(stats.neto_estimado_centavos,0);
  assert.equal(Number((await row("select sum(case when origen=$2 then -centavos when destino=$2 then centavos else 0 end) v from libro_contable where pedido_id=$1",[j.jid,'custodia:'+j.jid])).v),0);
 });
 await t.test('no code refunds only the actual paid amount and releases single-use benefit',async()=>{
  const j=await job(),c=await campaign('cliente',[j.cli]);await launch(c);await payPromo(j,c,await quote(j,c.codigo));
  await db.query("update custodias set codigo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);
  assert.equal(Number((await balance(j.cli)).saldo_disponible),8700);assert.equal(Number((await balance(j.soc)).saldo_disponible),0);
  assert.equal((await row('select estado from promociones_usos where pedido_id=$1',[j.jid])).estado,'revertido');
  assert.equal(await rpc('chamba_campaign_valid',[j.cli,c.id,'cliente']),true);
 });
 await t.test('private audience, account role, minimum, dates and pauses are checked at payment',async()=>{
  const j=await job(),other=await person(),c=await campaign('cliente',[j.cli],10,{},1000001);await launch(c);
  await assert.rejects(quote(j,c.codigo),/importe/);assert.equal(await rpc('chamba_campaign_valid',[other,c.id,'cliente']),false);
  await assert.rejects(rpc('chamba_campaign_activate',[j.soc,c.codigo]),/profesional/);
  const c2=await campaign('cliente',[j.cli],10);await launch(c2);const q=await quote(j,c2.codigo);
  await rpc('chamba_campaign_manage',[admin,'pausar',c2.id,{}]);await assert.rejects(payPromo(j,c2,q));assert.equal(await custody(j),undefined);
  await rpc('chamba_campaign_manage',[admin,'reactivar',c2.id,{}]);await payPromo(j,c2,await quote(j,c2.codigo));
  assert.equal(await rpc('chamba_campaign_valid',[j.cli,c2.id,'cliente']),false);
  await rpc('chamba_campaign_manage',[admin,'baja',c2.id,{}]);await assert.rejects(rpc('chamba_campaign_manage',[admin,'reactivar',c2.id,{}]));
  const unknownAge=await campaign('cliente',[other],10,{edad_min:17,edad_max:22});assert.equal((await rpc('chamba_campaign_manage',[admin,'audiencia',unknownAge.id,{}])).cantidad,0);await assert.rejects(launch(unknownAge),/destinatarios/);
  const future=await campaign('cliente',[other]);await db.query("update promociones set inicio=clock_timestamp()+interval '1 hour' where id=$1",[future.id]);await launch(future);assert.equal(await rpc('chamba_campaign_valid',[other,future.id,'cliente']),false);
 });
 await t.test('professional benefits use remaining margin; cannot masquerade as customer codes',async()=>{
  const j=await job(),clientCode=await campaign('cliente',[j.cli],8),partnerCode=await campaign('socio',[j.soc],5);await launch(clientCode);await launch(partnerCode);
  await rpc('chamba_campaign_activate',[j.soc,partnerCode.codigo]);await assert.rejects(quote(j,partnerCode.codigo));
  const q=await quote(j,clientCode.codigo);assert.equal(q.descuento_centavos,80000);assert.equal(q.beneficio_profesional_centavos,50000);assert.equal(q.comision_centavos,50000);assert.equal(q.neto_profesional_centavos,870000);
  await payPromo(j,clientCode,q);assert.equal(Number((await row("select monto from movimientos_simulados where pedido_id=$1 and tipo='bloqueo'",[j.jid])).monto),8700);assert.equal((await row('select count(*)::int n from promociones_usos where pedido_id=$1',[j.jid])).n,2);
  const k=await job(),cc=await campaign('cliente',[k.cli],13),pc=await campaign('socio',[k.soc],5);await launch(cc);await launch(pc);await rpc('chamba_campaign_activate',[k.soc,pc.codigo]);const q2=await quote(k,cc.codigo);assert.equal(q2.beneficio_profesional_centavos,0);await payPromo(k,cc,q2);assert.equal(await rpc('chamba_campaign_valid',[k.soc,pc.id,'profesional']),true);
 });
 await t.test('changed quotes and second jobs cannot double-spend a code',async()=>{
 const j=await job(),c=await campaign('cliente',[j.cli],10);await launch(c);const q=await quote(j,c.codigo);
 await assert.rejects(payPromo(j,c,{...q,revision:'wrong'}),/beneficio/);assert.equal(await custody(j),undefined);
 await payPromo(j,c,q);const next=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,lat,lng) values($1,$2,'Fletes','Second','nuevo',-34.6,-58.4)",[next,j.cli]);const o=await rpc('chamba_job_action',[j.soc,'offer',next,{precio:10000}]);
 await assert.rejects(quote({...j,jid:next,oid:o.id},c.codigo),/Código/);assert.equal(await row('select * from custodias where pedido_id=$1',[next]),undefined);
 });
 await t.test('dispute settlement uses discounted paid total and balanced effective commission',async()=>{
 const j=await job(),c=await campaign('cliente',[j.cli],13);await launch(c);await payPromo(j,c,await quote(j,c.codigo));await finish(j);const r=await claim(j);await rpc('chamba_claim',[admin,'take',r.id,{}]);
 const result=await rpc('chamba_claim',[admin,'resolve',r.id,{cliente_centavos:435000,motivo:'Reparto de prueba'}]);assert.equal(Number(result.comision_cliente)+Number(result.comision_socio),50000);
 assert.equal(Number((await balance(j.cli)).saldo_disponible),4100);assert.equal(Number((await balance(j.soc)).saldo_disponible),4100);
 assert.equal((await row('select estado from promociones_usos where pedido_id=$1',[j.jid])).estado,'utilizado');
 });
 await t.test('campaign controls and audience tables reject browser and non-admin access',async()=>{
  await assert.rejects(rpc('chamba_campaign_manage',[await person(),'crear',id(),{}]),/administración/);
  for(const table of ['promociones','promociones_destinatarios','promociones_usos','promociones_activaciones'])assert.equal((await row("select has_table_privilege('authenticated',$1,'SELECT') v",[table])).v,false);
  for(const fn of ['chamba_promo_quote(uuid,uuid,text)','chamba_campaign_manage(uuid,text,uuid,jsonb)'])assert.equal((await row("select has_function_privilege('anon',$1,'EXECUTE') v",[fn])).v,false);
 });
 await t.test('promotion limits never spend cash or stack beyond the available commission',async()=>{
 const full=await rpc('chamba_promo_preview',[10000000,13,3000000]);
 assert.equal(full.cliente_paga_centavos,8700000);assert.equal(full.socio_recibe_centavos,8200000);
 assert.equal(full.reserva_procesador_centavos,500000);assert.equal(full.chamba_disponible_centavos,0);
 assert.equal(full.credito_socio_aplicado_centavos,0);assert.equal(full.credito_socio_restante_centavos,3000000);
 for(const pct of [0,14,18,100,null]) await assert.rejects(rpc('chamba_promo_preview',[10000000,pct,0]),/1% al 13%/);
 for(const total of [100100,1234567,10000000]) for(const pct of [1,7,13]) {
  const r=await rpc('chamba_promo_preview',[total,pct,3000000]);
  assert.equal(r.fondos_propios_centavos,0);assert.ok(r.chamba_disponible_centavos>=0);
  assert.equal(r.cliente_paga_centavos,r.socio_recibe_centavos+r.reserva_procesador_centavos+r.chamba_disponible_centavos);
  assert.ok(r.descuento_cliente_centavos+r.credito_socio_aplicado_centavos<=Math.floor(total*.13));
 }
 await assert.rejects(db.exec('update promociones_politica set porcentaje_habilitado_maximo=14'),/check/);
 await assert.rejects(db.exec('update promociones_politica set permitir_fondos_propios=true'),/check/);
 await assert.rejects(db.exec('update promociones_politica set credito_retirable=true'),/check/);
 assert.equal((await row("select has_function_privilege('authenticated','chamba_promo_preview(bigint,integer,bigint)','EXECUTE') v")).v,false);
 });
 await t.test('push delivery follows session ownership, isolates leases and stops after logout',async()=>{
  const a=await person(),b=await person('socio'),sa=id(),sb=id();
  await db.query('insert into usuario_sesiones(id,usuario_id) values($1,$2),($3,$4)',[sa,a,sb,b]);
  const token='ExpoPushToken[synthetic-test-device]';
  await assert.rejects(rpc('chamba_push_register',[a,sb,token,'ios',true]),/Sesión/);
  await rpc('chamba_notify',[[a],'push-old','Old','Old']);
  await rpc('chamba_push_register',[a,sa,token,'ios',true]);
  await rpc('chamba_notify',[[a],'push-new','New','New']);
  let claimed=(await db.query('select * from chamba_push_claim()')).rows;
  assert.equal(claimed.length,1); assert.equal(claimed[0].usuario_id,a);
  assert.equal((await db.query('select * from chamba_push_claim()')).rows.length,0);
  const first=claimed[0];
  await rpc('chamba_push_ack',[first.id,id(),'entregado']);
  assert.equal((await row('select estado from push_entregas where id=$1',[first.id])).estado,'pendiente');
  await rpc('chamba_push_ack',[first.id,first.lease,'recibo','ticket']);
  await db.query("update push_entregas set siguiente_at=clock_timestamp()-interval '1 minute' where id=$1",[first.id]);
  claimed=(await db.query('select * from chamba_push_claim()')).rows;assert.equal(claimed[0].estado,'recibo');
  await rpc('chamba_push_register',[b,sb,token,'android',true]);
  await rpc('chamba_push_ack',[first.id,claimed[0].lease,'fallido',null,'DeviceNotRegistered',true]);
  assert.equal((await row('select activo from push_dispositivos where token=$1',[token])).activo,true);
  await rpc('chamba_notify',[[b],'push-b','New','New']);
  claimed=(await db.query('select * from chamba_push_claim()')).rows;assert.equal(claimed.length,1);assert.equal(claimed[0].usuario_id,b);
  await db.query('update usuario_sesiones set revocada_at=clock_timestamp() where id=$1',[sb]);
  assert.equal((await db.query('select * from chamba_push_claim()')).rows.length,0);
  assert.equal((await row('select estado from push_entregas where id=$1',[claimed[0].id])).estado,'cancelado');
  for(const table of ['push_entregas','push_dispositivos']) assert.equal((await row("select has_table_privilege('authenticated',$1,'SELECT') v",[table])).v,false);
  assert.equal((await row("select has_function_privilege('anon','chamba_push_claim()','EXECUTE') v")).v,false);
 });

 await t.test('new job notices respect specialty, approval, distance, blocks and favorite-only jobs',async()=>{
  const cli=await person(),eligible=await person('socio'),other=await person('socio'),blocked=await person('socio'),pending=await person('socio'),far=await person('socio');
  await db.query("update usuarios set especialidad='Gas' where id=$1",[other]);await db.query("update usuarios set estado='pendiente' where id=$1",[pending]);await db.query('update ubicaciones set lat=0,lng=0 where usuario_id=$1',[far]);await db.query("insert into relaciones_socio(cliente_id,socio_id,tipo) values($1,$2,'bloqueado')",[cli,blocked]);
  const j=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,lat,lng) values($1,$2,'Fletes','Private address and description','nuevo',-34.6,-58.4)",[j,cli]);
  const n=(await db.query("select * from notificaciones where pedido_id=$1 and clave like 'trabajo_disponible:%'",[j])).rows;assert.ok(n.some(r=>r.usuario_id===eligible));for(const u of [cli,other,blocked,pending,far])assert.ok(!n.some(r=>r.usuario_id===u));assert.ok(n.every(r=>r.enviar_email===false&&!r.push_mensaje.includes('Private')));
  await db.query("update pedidos set descripcion='Changed' where id=$1",[j]);assert.equal(Number((await row("select count(*) n from notificaciones where pedido_id=$1",[j])).n),n.length);
  const favorite=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,socio_preferido_id) values($1,$2,'Fletes','Favorite','nuevo',$3)",[favorite,cli,far]);const targeted=(await db.query('select * from notificaciones where pedido_id=$1',[favorite])).rows;assert.equal(targeted.length,1);assert.equal(targeted[0].usuario_id,far);
 });
 await t.test('push skips new-job announcements after cancellation and skips already read notices',async()=>{
  const u=await person('socio'),sid=id();await db.query('insert into usuario_sesiones(id,usuario_id) values($1,$2)',[sid,u]);await rpc('chamba_push_register',[u,sid,'ExpoPushToken[notice-test]','ios',true]);
  const cli=await person(),jid=id();await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,socio_preferido_id) values($1,$2,'Fletes','Test','nuevo',$3)",[jid,cli,u]);await db.query("update pedidos set estado='cancelado' where id=$1",[jid]);const rows=(await db.query('select * from chamba_push_claim()')).rows;assert.ok(!rows.some(r=>r.usuario_id===u));assert.equal((await row("select e.estado from push_entregas e join notificaciones n on n.id=e.notificacion_id where n.pedido_id=$1",[jid])).estado,'cancelado');
  await db.query('update usuario_sesiones set revocada_at=clock_timestamp() where id=$1',[sid]);
 });
 await t.test('messages and offers notify only the recipient without adding email traffic',async()=>{
 const j=await job();let notices=(await db.query("select * from notificaciones where pedido_id=$1 and enviar_email=false and clave like 'oferta:%'",[j.jid])).rows;
 assert.equal(notices.length,1);assert.equal(notices[0].usuario_id,j.cli);assert.equal(notices[0].titulo,'¡Tenés una oferta en Fletes!');
 await pay(j);assert.equal((await row("select titulo from notificaciones where pedido_id=$1 and usuario_id=$2 and clave=$3",[j.jid,j.soc,j.jid+':pago'])).titulo,'¡Tenés un trabajo pendiente!');const retry=id();await rpc('chamba_send_message',[j.cli,j.jid,retry,'Private chat text']);await rpc('chamba_send_message',[j.cli,j.jid,retry,'Private chat text']);
 notices=(await db.query("select * from notificaciones where pedido_id=$1 and clave like 'mensaje:%'",[j.jid])).rows;
 assert.equal(notices.length,1);assert.equal(notices[0].usuario_id,j.soc);assert.equal(notices[0].enviar_email,false);assert.ok(!notices[0].mensaje.includes('Private'));
 });
 await t.test('favorites notify once, eligible competitors see anonymous prices and completed chats never reopen',async()=>{
  const j=await job();const rival=await person('socio'), outsider=await person('socio');
  await db.query("update ubicaciones set lat=0,lng=0 where usuario_id=$1",[outsider]);
  await db.query("insert into relaciones_socio(cliente_id,socio_id,tipo) values($1,$2,'favorito')",[j.cli,j.soc]);
  await db.query("update relaciones_socio set tipo='favorito' where cliente_id=$1 and socio_id=$2",[j.cli,j.soc]);
  assert.equal(Number((await row("select count(*) n from notificaciones where usuario_id=$1 and titulo='Te eligieron como favorito'",[j.soc])).n),1);
  let offers=await rpc('chamba_competitor_offers',[rival,j.jid]);assert.equal(offers.length,1);assert.equal(offers[0].precio_ofertado,10000);assert.equal(offers[0].propia,false);assert.equal('socio_id' in offers[0],false);assert.equal('socio_nombre' in offers[0],false);
  await assert.rejects(rpc('chamba_competitor_offers',[outsider,j.jid]),/zona/);
  await assert.rejects(rpc('chamba_competitor_offers',[j.cli,j.jid]),/consultar/);
  await db.query("insert into relaciones_socio(cliente_id,socio_id,tipo) values($1,$2,'bloqueado')",[j.cli,rival]);
  await assert.rejects(rpc('chamba_competitor_offers',[rival,j.jid]),/disponible/);
  await db.query("delete from relaciones_socio where cliente_id=$1 and socio_id=$2",[j.cli,rival]);
  await db.query("update pedidos set socio_preferido_id=$1 where id=$2",[j.soc,j.jid]);
  await assert.rejects(rpc('chamba_competitor_offers',[rival,j.jid]),/disponible/);
  await pay(j);await rpc('chamba_send_message',[j.cli,j.jid,id(),'Antes del código']);await finish(j);
  assert.equal((await row('select chat_habilitado from pedidos where id=$1',[j.jid])).chat_habilitado,false);
  for(const actor of [j.cli,j.soc])await assert.rejects(rpc('chamba_send_message',[actor,j.jid,id(),'Después']),/conversación/);
  await db.query('update pedidos set chat_habilitado=true where id=$1',[j.jid]);assert.equal((await row('select chat_habilitado from pedidos where id=$1',[j.jid])).chat_habilitado,false);
  await assert.rejects(rpc('chamba_competitor_offers',[rival,j.jid]),/consultar/);
 });
 for(const company of [false,true])await t.test('pending '+(company?'company':'partner')+' can hire, chat and reclaim, but cannot provide work',async()=>{
 const j=await job();await db.query("update usuarios set tipo='socio',estado='pendiente',empresa=$1 where id=$2",[company?{razon_social:'Pending Company',cuit:'30712345671',representante:'Synthetic Representative'}:null,j.cli]);
 await pay(j);assert.equal((await custody(j)).cliente_id,j.cli);
 await rpc('chamba_send_message',[j.cli,j.jid,id(),'Consulta del cliente']);
 await assert.rejects(rpc('chamba_job_action',[j.cli,'finish',j.jid,{codigo:'1234'}]),/revisión/);
 const other=await job();
 for(const name of ['chamba_job_action','chamba_job_action_legacy']){
  await assert.rejects(rpc(name,[j.cli,'offer',other.jid,{precio:10000}]),/revisión/);
  await assert.rejects(rpc(name,[j.cli,'counter',other.oid,{precio:11000}]),/revisión/);
 }
 await assert.rejects(rpc('chamba_send_message',[j.cli,other.jid,id(),'No autorizado']),/conversación/);
 await finish(j);await claim(j);
 assert.equal((await row('select estado from usuarios where id=$1',[j.cli])).estado,'pendiente');
 });
 await t.test('pending customer can withdraw a full no-code refund',async()=>{
 const j=await job();await db.query("update usuarios set tipo='socio',estado='pendiente' where id=$1",[j.cli]);await pay(j);
 await db.query("update custodias set codigo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);
 await rpc('chamba_withdraw',[j.cli,{request_id:id(),centavos:1000000,destino:'Cuenta simulada',motivo:'Devolución'}]);assert.equal(Number((await balance(j.cli)).saldo_disponible),0);
 });
 await t.test('registration atomically retains per-specialty licenses and fiscal document path',async()=>{
 const uid=id(),details=[{especialidad:'Gas',matricula:'G123',organismo:'Test'}];
 await rpc('chamba_register',[{id:uid,fecha_nacimiento:'2000-01-01',nombre:'Synthetic',email:uid+'@example.invalid',tipo:'socio',estado:'pendiente',especialidad:'Gas',especialidades_detalle:details,documento_fiscal_path:uid+'/synthetic.pdf'},[]]);
 const u=await row('select especialidades_detalle,documento_fiscal_path from usuarios where id=$1',[uid]);assert.deepEqual(u.especialidades_detalle,details);assert.equal(u.documento_fiscal_path,uid+'/synthetic.pdf');
 });
 await t.test('company is one provider: custody and proceeds belong to its account',async()=>{
 const j=await job();const company={razon_social:'Synthetic Company SA',cuit:'30123456781',representante:'Synthetic Representative'};
 const registered=id();const anotherCompany={...company,cuit:'20123456786'};
 await rpc('chamba_register',[{id:registered,nombre:'Company registration',email:registered+'@example.invalid',tipo:'socio',estado:'pendiente',nombre_usuario:'empresa_'+registered.slice(0,8),empresa:anotherCompany},[]]);
 const registeredRow=await row('select empresa,estado,email_verificado from usuarios where id=$1',[registered]);assert.deepEqual(registeredRow.empresa,anotherCompany);assert.equal(registeredRow.estado,'pendiente');assert.equal(registeredRow.email_verificado,false);
 await db.query('update usuarios set empresa=$1 where id=$2',[company,j.soc]);
 await assert.rejects(db.query('update usuarios set empresa=$1 where id=$2',[company,j.cli]));
 const another=await person('socio');await assert.rejects(db.query('update usuarios set empresa=$1 where id=$2',[company,another]));
 await pay(j);await finish(j);await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);
 assert.equal((await custody(j)).socio_id,j.soc);assert.equal(Number((await balance(j.soc)).saldo_disponible),8200);assert.equal(Number((await balance(another)).saldo_disponible),0);
 });
 await t.test('mobile checkout rejects changed prices and conditions before charging',async()=>{
 const j=await job();const c=await row('select codigo_dias,retencion_horas,comision_bps,minimo_centavos from chamba_config');
 await assert.rejects(rpc('chamba_accept_quote',[j.cli,j.oid,9000,c,'1234']),/precio/);
 await assert.rejects(rpc('chamba_accept_quote',[j.cli,j.oid,10000,{...c,codigo_dias:99},'1234']),/condiciones/);
 assert.equal(await custody(j),undefined);
 await rpc('chamba_accept_quote',[j.cli,j.oid,10000,c,'1234']);await rpc('chamba_accept_quote',[j.cli,j.oid,10000,c,'9999']);
 assert.equal((await custody(j)).estado,'pendiente_codigo');assert.equal((await row('select codigo_verificacion from pedidos where id=$1',[j.jid])).codigo_verificacion,'1234');
 });
 await t.test('payment requires explicit notice and code starts a hold, never immediate payout',async()=>{
 const j=await job();await assert.rejects(rpc('chamba_job_action',[j.cli,'accept',j.oid,{codigo:'1234'}]),/acept/);await pay(j);await pay(j);assert.equal((await custody(j)).estado,'pendiente_codigo');
 await assert.rejects(rpc('chamba_job_action',[j.cli,'finish',j.jid,{codigo:'1234'}]),/Solo el socio/);
 await finish(j);await finish(j);const e=await custody(j);assert.equal(e.estado,'retenido');assert.equal(new Date(e.reclamo_hasta)-new Date(e.codigo_at),48*3600000);assert.equal(Number((await balance(j.soc)).saldo_disponible),0);
 await rpc('chamba_tick',[]);assert.equal((await custody(j)).estado,'retenido');await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);await rpc('chamba_tick',[]);assert.equal(Number((await balance(j.soc)).saldo_disponible),8200);assert.equal(Number((await balance(j.soc)).saldo_bloqueado),0);assert.equal((await row("select count(*)::int n from libro_contable where pedido_id=$1 and destino='comisiones'",[j.jid])).n,1);
 await assert.rejects(claim(j),/48 horas/);
 });
 await t.test('no code after seven days refunds client in full and charges no commission',async()=>{
 const j=await job();await pay(j);await db.query("update custodias set codigo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await assert.rejects(finish(j),/plazo/);await rpc('chamba_tick',[]);assert.equal((await custody(j)).estado,'devuelto');assert.equal(Number((await balance(j.cli)).saldo_disponible),10000);assert.equal(Number((await balance(j.soc)).saldo_disponible),0);assert.equal((await row("select count(*)::int n from libro_contable where pedido_id=$1 and destino='comisiones'",[j.jid])).n,0);
 });
 await t.test('code just before deadline wins; duplicate code and tick cannot refund',async()=>{const j=await job();await pay(j);await db.query("update custodias set codigo_hasta=clock_timestamp()+interval '1 minute' where pedido_id=$1",[j.jid]);await finish(j);await db.query("update custodias set codigo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);assert.equal((await custody(j)).estado,'retenido');});
 for(const [name,portion,fee,price] of [['full client',100,180000,10000],['full partner',0,180000,10000],['45/55',45,180000,10000],['minimum fee 45/55',45,100000,2000]])await t.test('administrative split '+name,async()=>{
 const j=await job(price);await pay(j);await finish(j);const r=await claim(j);assert.equal((await custody(j)).estado,'en_disputa');await assert.rejects(claim(j),/48 horas|ya tiene/);await assert.rejects(rpc('chamba_claim',[j.soc,'resolve',r.id,{cliente_centavos:price*portion,motivo:'Resolución'}]),/administración/);
 await rpc('chamba_claim',[admin,'take',r.id,{}]);const result=await rpc('chamba_claim',[admin,'resolve',r.id,{cliente_centavos:price*portion,motivo:'Resolución fundada'}]);assert.equal(result.estado,'finalizado');assert.equal(Number(result.comision_cliente)+Number(result.comision_socio),fee);assert.equal(Number((await balance(j.cli)).saldo_disponible)*100,price*portion-Math.round(fee*portion/100));assert.equal(Number((await balance(j.soc)).saldo_disponible)*100,price*(100-portion)-(fee-Math.round(fee*portion/100)));
 const before=(await row('select count(*)::int n from libro_contable where pedido_id=$1',[j.jid])).n;await rpc('chamba_claim',[admin,'resolve',r.id,{cliente_centavos:0,motivo:'Retry'}]);assert.equal((await row('select count(*)::int n from libro_contable where pedido_id=$1',[j.jid])).n,before);
 const net=await row("select sum(case when origen=$2 then -centavos when destino=$2 then centavos else 0 end)::bigint v from libro_contable where pedido_id=$1",[j.jid,'custodia:'+j.jid]);assert.equal(Number(net.v),0);
 });
 await t.test('47h59 claim remains frozen indefinitely; age is visual and notifications deduplicate',async()=>{
 const j=await job();await pay(j);await finish(j);await db.query("update custodias set codigo_at=clock_timestamp()-interval '47 hours 59 minutes',reclamo_hasta=clock_timestamp()+interval '1 minute' where pedido_id=$1",[j.jid]);const r=await claim(j);await db.query("update reclamos set created_at=clock_timestamp()-interval '50 days' where id=$1",[r.id]);await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '49 days' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);await rpc('chamba_tick',[]);assert.equal((await custody(j)).estado,'en_disputa');assert.equal(Number((await balance(j.soc)).saldo_disponible),0);assert.equal((await row("select count(*)::int n from notificaciones where reclamo_id=$1 and clave like '%antiguedad%'",[r.id])).n,2);
 });
 await t.test('conduct claim never freezes money; suspended/baja users can respond but cannot work',async()=>{
 const j=await job();await pay(j);const r=await claim(j,'conducta');assert.equal((await custody(j)).estado,'pendiente_codigo');await rpc('chamba_account',[admin,j.soc,'baja','Amenazas comprobadas']);await assert.rejects(finish(j),/habilitada/);await rpc('chamba_claim',[j.soc,'respond',r.id,{descripcion:'Mi descargo',adjuntos:[]}]);await rpc('chamba_claim',[admin,'resolve',r.id,{motivo:'Conducta revisada'}]);assert.equal((await custody(j)).estado,'pendiente_codigo');
 });
 await t.test('baja during dispute keeps funds frozen; later release starts a new seven-day lot',async()=>{
 const j=await job();await pay(j);await finish(j);const r=await claim(j);await rpc('chamba_account',[admin,j.soc,'baja','Motivo obligatorio']);await db.query("update usuarios set baja_at=clock_timestamp()-interval '30 days' where id=$1",[j.soc]);await rpc('chamba_tick',[]);assert.equal((await custody(j)).estado,'en_disputa');await rpc('chamba_claim',[admin,'resolve',r.id,{cliente_centavos:0,motivo:'A favor del socio'}]);const l=await row('select * from saldo_lotes where titular_id=$1',[j.soc]);assert.ok(Math.abs(new Date(l.vence_at)-new Date(l.disponible_at)-7*86400000)<1000);
 await db.query("update saldo_lotes set vence_at=clock_timestamp()-interval '1 second' where id=$1",[l.id]);await assert.rejects(rpc('chamba_withdraw',[j.soc,{request_id:id(),centavos:1,destino:'Prueba',motivo:'Prueba'}]),/insuficiente/);await rpc('chamba_tick',[]);await rpc('chamba_tick',[]);assert.equal(Number((await balance(j.soc)).saldo_disponible),0);assert.equal((await row("select count(*)::int n from libro_contable where titular_id=$1 and motivo='saldo_no_reclamado'",[j.soc])).n,1);
 });
 await t.test('withdrawal is atomic, idempotent, limited by balance and ledger is immutable',async()=>{
 const args={request_id:id(),centavos:10000,destino:'Cuenta simulada',motivo:'Prueba'};await rpc('chamba_withdraw',[admin,args]);const count=(await row("select count(*)::int n from libro_contable where motivo='retiro_simulado'")).n;await rpc('chamba_withdraw',[admin,args]);assert.equal((await row("select count(*)::int n from libro_contable where motivo='retiro_simulado'")).n,count);await assert.rejects(rpc('chamba_withdraw',[admin,{...args,request_id:id(),centavos:999999999999}]),/insuficiente/);await assert.rejects(db.exec("update libro_contable set motivo='edited'"),/inmutable/);await assert.rejects(db.exec('delete from auditoria'),/inmutable/);
 });
 await t.test('commission correction adds ledger entry, cannot exceed original commission',async()=>{const j=await job();await pay(j);await finish(j);await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);const data={pedido_id:j.jid,titular_id:j.cli,centavos:10000,motivo:'Corrección fundada',request_id:id()};await rpc('chamba_adjust',[admin,data]);await rpc('chamba_adjust',[admin,data]);assert.equal(Number((await balance(j.cli)).saldo_disponible),100);await assert.rejects(rpc('chamba_adjust',[admin,{...data,request_id:id(),centavos:180000}]),/supera/);});
 await t.test('reminders at days 3,5,6; outbox lease and retry acknowledgement',async()=>{const j=await job();await pay(j);await db.query("update custodias set pagado_at=clock_timestamp()-interval '6 days 1 minute' where pedido_id=$1",[j.jid]);await rpc('chamba_tick',[]);await rpc('chamba_tick',[]);assert.equal((await row("select count(*)::int n from notificaciones where pedido_id=$1 and clave like '%recordatorio%'",[j.jid])).n,5);const notices=(await db.query('select * from chamba_outbox_claim()')).rows;assert.equal(notices.length,5);const n=notices[0];await rpc('chamba_outbox_ack',[n.id,n.lease,'retry']);assert.equal((await row('select lease from notificaciones where id=$1',[n.id])).lease,null);await rpc('chamba_outbox_ack',[n.id,id(),null]);assert.equal((await row('select enviado_at from notificaciones where id=$1',[n.id])).enviado_at,null);});
 await t.test('private tables and financial RPCs are denied to browser roles',async()=>{for(const table of ['custodias','reclamos','reclamo_adjuntos','libro_contable','saldo_lotes','auditoria','notificaciones','chamba_config']){assert.equal((await row("select has_table_privilege('anon',$1,'SELECT') a,has_table_privilege('authenticated',$1,'SELECT') b",[table])).a,false);assert.equal((await row('select relrowsecurity r from pg_class where oid=$1::regclass',[table])).r,true);}assert.equal((await row("select has_function_privilege('anon','chamba_tick()','EXECUTE') v")).v,false);});
 }finally{await db.close();}
});
