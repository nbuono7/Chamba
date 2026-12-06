const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');
test('email delivery rejects provider failures and escapes user content',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../emailService.js'),'utf8');let status=429,request;
 const sandbox={require:()=>require('../lib/changa-copy.cjs'),module:{exports:{}},AbortSignal,console:{error(){}},process:{env:{RESEND_API_KEY:'fake-key-for-local-test'}},mockFetch:async(url,options)=>{request=JSON.parse(options.body);return {ok:status===200,status};}};
 vm.runInNewContext(source.replace(/^const fetch = .*\n/,'const fetch=mockFetch;\n'),sandbox);
 await assert.rejects(sandbox.module.exports.emailNuevoMensaje('<img src=x onerror=alert(1)>','test@example.invalid','Fletes'),/429/);
 status=200;await sandbox.module.exports.emailNuevoMensaje('<img src=x onerror=alert(1)>','test@example.invalid','Fletes');
 assert.ok(request.html.includes('&lt;img'));assert.ok(!request.html.includes('<img'));
});
test('marketing includes unsubscribe headers and support footer; login email has no marketing unsubscribe',async()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../emailService.js'),'utf8');let request;
 const sandbox={require:()=>require('../lib/changa-copy.cjs'),module:{exports:{}},AbortSignal,console:{error(){}},process:{env:{RESEND_API_KEY:'fake',FROM_EMAIL:'notificaciones@chambaok.com.ar'}},mockFetch:async(url,options)=>{request=JSON.parse(options.body);return {ok:true};}};
 vm.runInNewContext(source.replace(/^const fetch = .*\n/,'const fetch=mockFetch;\n'),sandbox);
 await sandbox.module.exports.emailPromocion('a@example.test','Promo','<script>','1','https://example.test/baja?t=abc');
 assert.match(request.from,/promociones@chambaok/);assert.equal(request.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');assert.match(request.html,/Dejar de recibir promociones/);assert.match(request.html,/asistencia@chambaok.com.ar/);assert.ok(!request.html.includes('<script>'));
 await sandbox.module.exports.emailCodigoVerificacion('Nombre','a@example.test','123456');assert.match(request.from,/notificaciones@chambaok/);assert.equal(request.headers,undefined);assert.ok(!request.html.includes('Dejar de recibir promociones'));assert.match(request.html,/No respondas/);
});
