const {test}=require('node:test');const assert=require('node:assert/strict');const prefs=require('../lib/email-preferences.cjs');
test('unsubscribe signatures are purpose-specific and bound to user and email',()=>{
 const sig=prefs.signature('user','a@example.test','secret');assert.equal(prefs.valid('user','a@example.test',sig,'secret'),true);
 for(const args of [['other','a@example.test',sig,'secret'],['user','b@example.test',sig,'secret'],['user','a@example.test',sig,'wrong'],['user','a@example.test','bad','secret']])assert.equal(prefs.valid(...args),false);
});
test('marketing checks current preference; opt-out does not suppress operational mail',async()=>{
 let enabled=false,sent=[];const mailer={emailPromocion:async()=>sent.push('promo'),emailEvento:async()=>sent.push('operation')};
 const db=async path=>path.startsWith('usuarios')?[{email:'a@example.test'}]:path.startsWith('preferencias')?[{promociones:enabled}]:[{estado:'activa',inicio:'2020-01-01',fin:'2099-01-01'}];
 const n={usuario_id:'u',clave:'promo-email:campaign',id:'n'};
 assert.equal(await prefs.deliverNotice(n,{db,mailer,secret:'s'}),'omitido');assert.deepEqual(sent,[]);
 await prefs.deliverNotice({...n,clave:'pago'},{db,mailer,secret:'s'});assert.deepEqual(sent,['operation']);
 enabled=true;await prefs.deliverNotice(n,{db,mailer,secret:'s'});assert.deepEqual(sent,['operation','promo']);
 enabled=false;await prefs.deliverNotice(n,{db,mailer,secret:'s'});assert.equal(sent.length,2);
});
test('paused or expired campaigns do not send email',async()=>{
 for(const c of [{estado:'pausada',inicio:'2020-01-01',fin:'2099-01-01'},{estado:'activa',inicio:'2020-01-01',fin:'2021-01-01'}]){
 const db=async p=>p.startsWith('usuarios')?[{email:'a@b.test'}]:p.startsWith('preferencias')?[{promociones:true}]:[c];
 assert.equal(await prefs.deliverNotice({usuario_id:'u',clave:'promo:c'},{db,mailer:{emailPromocion:()=>assert.fail('must not send')},secret:'s'}),'omitido');
 }
});
