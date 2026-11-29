const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
function page(setup=""){
 const dom=new JSDOM(fs.readFileSync('admin.html','utf8'),{url:'https://chamba.example',runScripts:'outside-only'});
 dom.window.eval(fs.readFileSync('assets/shared/purify.min.js','utf8'));
 dom.window.eval(fs.readFileSync('assets/shared/chamba.js','utf8'));
 dom.window.eval(fs.readFileSync('assets/pages/admin-0.js','utf8')+'\n'+setup);
 dom.window.onload=null;
 return dom;
}
test('admin dashboard preserves separate rows and cells, escaped content and button actions',async()=>{
 const dom=page(`pedidos=[{id:'one',servicio:'Plomería',descripcion:'<img src=x onerror=alert(1)>',estado:'completado',created_at:'2026-11-29'},{id:'two',servicio:'Gas',descripcion:'Segundo pedido',estado:'nuevo'}];usuarios=[];renderDashboard();window.opened=null;verPedido=id=>window.opened=id;`),w=dom.window;
 const body=w.document.getElementById('dash-pedidos');
 assert.equal(body.rows.length,2);assert.equal(body.rows[0].cells.length,5);
 assert.equal(body.rows[1].cells[0].textContent,'Gas');assert.equal(body.querySelector('img'),null);
 body.querySelector('button').click();await Promise.resolve();assert.equal(w.opened,'one');
 const empty=w.document.getElementById('dash-socios-pending');assert.equal(empty.rows.length,1);assert.equal(empty.rows[0].cells[0].colSpan,4);
 await new Promise(resolve=>setTimeout(resolve,0)); dom.window.close();
});
test('row sanitizer retains colspan but removes executable markup',async()=>{
 const dom=page(),w=dom.window,body=w.document.getElementById('dash-pedidos');
 body.innerHTML=w.Chamba.tableRows('<tr><td colspan="5"><img src="x" onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">Link</a></td></tr>');
 assert.equal(body.rows.length,1);assert.equal(body.rows[0].cells[0].colSpan,5);
 assert.equal(body.querySelector('[onerror],script,[href^="javascript:"]'),null);
 await new Promise(resolve=>setTimeout(resolve,0)); dom.window.close();
});

test('all admin table sections keep their empty-state cell structure',async()=>{
 const dom=page('renderDashboard();renderPedidos();renderClientesReg();renderSociosReg();renderSolicitudes();renderDisputas();renderIdentificacion();renderEspecialidades();renderPagos();');
 const bodies=[...dom.window.document.querySelectorAll('tbody')];
 assert.equal(bodies.length,10);
 for(const body of bodies){assert.equal(body.rows.length,1,body.id);assert.ok(body.rows[0].cells[0].colSpan>=4,body.id);}
 await new Promise(resolve=>setTimeout(resolve,0));dom.window.close();
});
