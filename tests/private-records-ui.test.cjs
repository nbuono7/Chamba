const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const {csv}=require('../lib/private-records.cjs');
test('CSV neutralizes formulas including whitespace and quotes multiline fields',()=>{
 const result=csv(['x','n'],[{x:' \t=cmd()',n:123},{x:'+formula',n:0},{x:'a;"b\nc',n:null}]);assert.ok(result.startsWith('\uFEFF'));assert.match(result,/' \t=cmd\(\)/);assert.match(result,/'\+formula/);assert.match(result,/"a;""b\nc"/);assert.match(result,/"123"/);
});
test('private registry renders untrusted data as text and uses scoped document links',async()=>{
 const dom=new JSDOM(fs.readFileSync('registros-privados.html','utf8'),{url:'https://chamba-vert.vercel.app',runScripts:'outside-only'}),w=dom.window,calls=[];
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.Chamba={api:async(base,path)=>{calls.push(path);return path.includes('/documentos')?{documentos:[]}:{rows:[{id:'11111111-1111-4111-8111-111111111111',nombre:'<img src=x onerror=alert(1)>',email:'private@example.invalid'}],more:false};}};
 w.eval(fs.readFileSync('assets/pages/registros-privados.js','utf8'));await new Promise(r=>setTimeout(r,10));assert.equal(w.document.querySelectorAll('#records img').length,0);assert.match(w.document.querySelector('#records').textContent,/<img/);w.document.querySelector('#records button').click();assert.match(w.document.querySelector('dl').textContent,/private@example.invalid/);w.document.querySelector('#documents button').click();await new Promise(r=>setTimeout(r,10));assert.match(calls.at(-1),/^\/api\/privado\/personas\/.*\/documentos$/);w.document.getElementById('close-detail').click();assert.equal(w.document.querySelector('dl').textContent,'');dom.window.close();
});
