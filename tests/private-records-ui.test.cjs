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
test('Excel export has typed amounts, safe text, frozen headers and separate related sheets',async()=>{
 const {xlsx}=require('../lib/private-records.cjs'),Excel=require('exceljs');
 const data=await xlsx('trabajos',['id','descripcion','pagado_centavos'],[{id:'00001',descripcion:'=HYPERLINK("https://evil.invalid")',pagado_centavos:123456}]);
 const book=new Excel.Workbook();await book.xlsx.load(data);const sheet=book.getWorksheet('Trabajos');
 assert.equal(sheet.getCell('A2').value,'00001');assert.equal(sheet.getCell('B2').type,Excel.ValueType.String);assert.equal(sheet.getCell('B2').formula,undefined);assert.equal(sheet.getCell('C2').value,1234.56);assert.equal(sheet.getCell('C1').value,'pagado (ARS)');assert.equal(sheet.views[0].ySplit,1);assert.ok(sheet.autoFilter);
 const people=new Excel.Workbook();await people.xlsx.load(await xlsx('personas',['id','dni','ubicaciones','empresa','especialidades_detalle'],[{id:'p1',dni:'00123456',ubicaciones:[{direccion:'Calle de prueba',tipo:'residencia'}],empresa:{cuit:'00123456789',razon_social:'Empresa',documento_path:'secret'},especialidades_detalle:[{especialidad:'Gas',matricula:'00042'}]}]));
 assert.equal(people.getWorksheet('Personas').getCell('B2').value,'00123456');assert.equal(people.getWorksheet('Ubicaciones').getCell('C2').value,'Calle de prueba');assert.equal(people.getWorksheet('Especialidades').getCell('C2').value,'00042');assert.equal(people.getWorksheet('Empresas').getCell('C2').value,'00123456789');assert.ok(!JSON.stringify(people.model).includes('secret'));
});
test('notification job links open the correct provider or client section',()=>{
 for(const [section,expected] of [['sub-trab-ofertas','trab:ofertas'],['sub-serv-proceso','serv:proceso'],['sub-negociacion','trab:negociacion']]){
 const id='11111111-1111-4111-8111-111111111111';
 const dom=new JSDOM(`<div class="subpage" id="${section}"><article class="trabajo-card" data-pedido="${id}"></article></div>`,{url:'https://chamba-vert.vercel.app/panel-socio?pedido='+id,runScripts:'outside-only'}),w=dom.window;
 let selected;w.irATrabajos=x=>selected='trab:'+x;w.irAServicio=x=>selected='serv:'+x;w.Element.prototype.scrollIntoView=function(){};w.Chamba={notice:()=>assert.fail('Job should be found')};
 w.eval(fs.readFileSync('assets/shared/social-ui.js','utf8'));w.ChambaFocusNotice();assert.equal(selected,expected);assert.equal(w.location.search,'');w.close();
 }
});
test('Excel uses Argentine wall time across midnight and preserves birth dates as native date cells',async()=>{
 const {xlsx}=require('../lib/private-records.cjs'),Excel=require('exceljs'),book=new Excel.Workbook();
 await book.xlsx.load(await xlsx('personas',['fecha_nacimiento','created_at'],[{fecha_nacimiento:'2006-06-07',created_at:'2026-12-03T01:30:00Z'},{fecha_nacimiento:null,created_at:'2026-12-03T03:00:00Z'}]));
 const ws=book.getWorksheet('Personas');assert.equal(ws.getCell('A2').value.toISOString(),'2006-06-07T00:00:00.000Z');assert.equal(ws.getCell('A2').numFmt,'dd/mm/yyyy');assert.equal(ws.getCell('B2').value.toISOString(),'2026-12-02T22:30:00.000Z');assert.equal(ws.getCell('B2').numFmt,'dd/mm/yyyy hh:mm');assert.equal(ws.getCell('B3').value.toISOString(),'2026-12-03T00:00:00.000Z');assert.equal(ws.getCell('A3').value,null);
});
