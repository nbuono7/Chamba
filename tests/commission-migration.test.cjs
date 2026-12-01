const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {randomUUID:id}=require('node:crypto');const {PGlite}=require('@electric-sql/pglite');const {unaccent}=require('@electric-sql/pglite/contrib/unaccent');
test('18% migration preserves paid terms and balances while repricing unpaid offers',async()=>{
 const db=new PGlite({extensions:{unaccent}});
 try{
  await db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));await db.exec(fs.readFileSync(path.join(__dirname,'constraints.sql'),'utf8'));await db.exec('create extension unaccent;');
  const target='20261201200059_commission_18_promotion_limits.sql';
  for(const f of fs.readdirSync(path.join(__dirname,'../supabase/migrations')).sort())if(f<target)await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',f),'utf8'));
  const cli=id(),soc=id(),paid=id(),open=id();
  await db.query("insert into usuarios(id,nombre,email,tipo,estado,email_verificado,especialidad) values($1,'Client','c@example.invalid','cliente','aprobado',true,'Fletes'),($2,'Partner','s@example.invalid','socio','aprobado',true,'Fletes')",[cli,soc]);
  await db.query("insert into ubicaciones(usuario_id,etiqueta,direccion,lat,lng,predeterminada) values($1,'Casa','Test',-34.6,-58.4,true)",[soc]);
  await db.exec("insert into especialidades(nombre,activa) values('Fletes',true)");
  await db.query("insert into pedidos(id,usuario_id,servicio,descripcion,estado,lat,lng) values($1,$3,'Fletes','Paid','nuevo',-34.6,-58.4),($2,$3,'Fletes','Open','nuevo',-34.6,-58.4)",[paid,open,cli]);
  const action=async(actor,name,j,args={})=>(await db.query('select chamba_job_action($1,$2,$3,$4) r',[actor,name,j,args])).rows[0].r;
  const po=await action(soc,'offer',paid,{precio:10000}),oo=await action(soc,'offer',open,{precio:10000});
  await action(cli,'accept',po.id,{codigo:'1234',acepto_aviso:true,aviso_version:'custodia-v2'});
  const before=(await db.query('select * from custodias')).rows;
  const balances=(await db.query('select id,saldo_disponible,saldo_bloqueado from usuarios order by id')).rows;
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',target),'utf8'));
  assert.deepEqual((await db.query('select * from custodias')).rows,before);
  assert.deepEqual((await db.query('select id,saldo_disponible,saldo_bloqueado from usuarios order by id')).rows,balances);
  const offers=(await db.query('select id,comision,precio_neto from ofertas')).rows;
  assert.equal(Number(offers.find(o=>o.id===po.id).comision),1300);
  assert.equal(Number(offers.find(o=>o.id===oo.id).comision),1800);
  assert.equal(Number(offers.find(o=>o.id===oo.id).precio_neto),8200);
  await action(soc,'finish',paid,{codigo:'1234'});
  await db.query("update custodias set reclamo_hasta=clock_timestamp()-interval '1 second' where pedido_id=$1",[paid]);await db.exec('select chamba_tick()');
  assert.equal(Number((await db.query('select saldo_disponible from usuarios where id=$1',[soc])).rows[0].saldo_disponible),8700);
 }finally{await db.close();}
});
