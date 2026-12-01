const {test}=require('node:test');const assert=require('node:assert/strict');const {JSDOM}=require('jsdom');const fs=require('node:fs');
const source=fs.readFileSync('assets/shared/chamba.js','utf8');
function page(status=200){
 const dom=new JSDOM('<html><body></body></html>',{url:'https://chamba.example/login',runScripts:'outside-only'}),w=dom.window;
 w.DOMPurify={sanitize:s=>s};w.AbortSignal.timeout=()=>undefined;
 w.localStorage.setItem('chamba_token','legacy');w.localStorage.setItem('chamba_user','{"tipo":"cliente"}');
 const calls=[];w.fetch=async(url,options)=>{calls.push([url,options]);return {ok:status===200,status,json:async()=>status===200?{token:'persistent'}:{error:'unavailable'}};};
 w.eval(source);return {dom,w,calls};
}
test('browser upgrades a stored session without asking for credentials',async()=>{
 const {dom,w,calls}=page();await new Promise(r=>setTimeout(r,0));assert.equal(w.localStorage.getItem('chamba_token'),'persistent');assert.equal(calls[0][1].headers.Authorization,'Bearer legacy');
 await w.Chamba.logout();assert.equal(w.localStorage.getItem('chamba_token'),null);assert.ok(calls.some(call=>call[0].endsWith('/api/usuarios/logout')));await new Promise(r=>setTimeout(r,0));dom.window.close();
});
test('network failure preserves session so restore and logout can be retried',async()=>{
 const {dom,w}=page(503);await new Promise(r=>setTimeout(r,0));assert.equal(w.localStorage.getItem('chamba_token'),'legacy');await assert.rejects(w.Chamba.logout());assert.equal(w.localStorage.getItem('chamba_token'),'legacy');dom.window.close();
});
