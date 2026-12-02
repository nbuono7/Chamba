const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {JSDOM}=require('jsdom');
test('company entry selects the provider workflow and restores personal labels when switching',()=>{
 const root=path.join(__dirname,'..');const dom=new JSDOM(fs.readFileSync(path.join(root,'registro.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/registro'});const w=dom.window;
 w.HTMLElement.prototype.scrollIntoView=function(){};w.Chamba={response:async()=>({ok:true,json:async()=>[]})};
 w.eval(fs.readFileSync(path.join(root,'assets/pages/registro-0.js'),'utf8'));
 w.document.getElementById('tipo-empresa').click();assert.equal(w.document.getElementById('empresa-fields').hidden,false);assert.match(w.document.querySelector('label[for="f-nombre"]').textContent,/comercial/);assert.equal(w.document.getElementById('socio-fields').classList.contains('visible'),false);
 assert.equal(w.document.getElementById('socio-fields').hidden,true);
 assert.equal(w.document.getElementById('f-dni-foto').disabled,true);
 assert.equal(w.document.getElementById('empresa-f-dni-foto').disabled,false);
 assert.equal(w.document.getElementById('tipo-socio').classList.contains('selected'),false);
 w.document.getElementById('f-dni').value='independiente';
 w.document.getElementById('empresa-f-dni').value='empresa';
 assert.equal(w.campoPrestador('f-dni').value,'empresa');
 w.selectTipo('socio');
 assert.equal(w.document.getElementById('empresa-fields').hidden,true);
 assert.equal(w.document.getElementById('empresa-f-dni-foto').disabled,true);
 assert.equal(w.document.getElementById('f-dni-foto').disabled,false);
 assert.equal(w.campoPrestador('f-dni').value,'independiente');
 w.selectTipo('cliente');assert.equal(w.document.getElementById('empresa-fields').hidden,true);assert.equal(w.document.getElementById('socio-fields').classList.contains('visible'),false);assert.match(w.document.querySelector('label[for="f-nombre"]').textContent,/completo/);dom.window.close();
});
test('specialties keep individual licenses, reject duplicates and stay excluded from company signup',()=>{
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../registro.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/registro'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.scrollIntoView=function(){};w.Chamba={response:async()=>({json:async()=>[]})};w.eval(fs.readFileSync(path.join(__dirname,'../assets/pages/registro-0.js'),'utf8'));
 d.getElementById('f-especialidad').innerHTML='<option>Fletes</option><option>Gas</option><option>Electricidad</option>';
 w.selectTipo('socio');d.getElementById('agregar-especialidad').click();const row=d.querySelector('.especialidad-extra'),select=row.querySelector('select');select.value='Gas';select.dispatchEvent(new w.Event('change'));
 assert.equal(row.querySelector('[data-campo="matricula"]').parentElement.hidden,false);assert.throws(()=>w.especialidadesDelSocio(),/matrícula/);
 row.querySelector('[data-campo="matricula"]').value='G-123';row.querySelector('[data-campo="organismo"]').value='Organismo Test';
 assert.deepEqual(JSON.parse(JSON.stringify(w.especialidadesDelSocio())),[{especialidad:'Fletes',matricula:'',organismo:''},{especialidad:'Gas',matricula:'G-123',organismo:'Organismo Test'}]);
 select.value='Fletes';assert.throws(()=>w.especialidadesDelSocio(),/repitas/);select.value='Gas';
 w.selectTipo('empresa');assert.equal(select.disabled,true);assert.equal(d.getElementById('f-documento-fiscal').disabled,true);assert.equal(d.getElementById('f-empresa-matriculados').disabled,false);assert.equal(d.getElementById('empresa-f-matricula'),null);assert.equal(d.getElementById('f-responsable-tecnico'),null);
 w.selectTipo('socio');assert.equal(select.disabled,false);row.querySelector('button').click();assert.equal(d.querySelector('.especialidad-extra'),null);
 for(const id of ['f-dni-foto','f-foto-perfil','empresa-f-dni-foto','empresa-f-foto-perfil'])assert.equal(d.getElementById(id).parentElement.querySelector('.hint,p'),null);
 dom.window.close();
});

test('ARCA required state follows primary and additional specialties and account switching',()=>{
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../registro.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/registro'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.scrollIntoView=function(){};w.Chamba={response:async()=>({json:async()=>[]})};w.eval(fs.readFileSync(path.join(__dirname,'../assets/pages/registro-0.js'),'utf8'));
 const main=d.getElementById('f-especialidad'),file=d.getElementById('f-documento-fiscal');main.innerHTML='<option>Fletes</option><option>Gas</option><option>Electricidad</option><option>Plomería</option>';
 w.selectTipo('socio');assert.equal(file.required,false);
 for(const service of ['Gas','Electricidad','Plomería']){main.value=service;w.onCambioEspecialidad();assert.equal(file.required,true);assert.match(d.querySelector('label[for="f-documento-fiscal"]').textContent,/obligatoria/);}
 main.value='Fletes';w.onCambioEspecialidad();assert.equal(file.required,false);
 w.agregarEspecialidad();const row=d.querySelector('.especialidad-extra'),extra=row.querySelector('select');extra.value='Gas';extra.dispatchEvent(new w.Event('change'));assert.equal(file.required,true);
 w.selectTipo('empresa');assert.equal(file.required,false);assert.equal(file.disabled,true);w.selectTipo('socio');assert.equal(file.required,true);
 row.querySelector('button').click();assert.equal(file.required,false);dom.window.close();
});

test('pending partner and company enter customer panel with the matching review notice',async()=>{
 for(const empresa of [null,{razon_social:'Empresa de prueba'}]){
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../panel-cliente.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/panel-cliente'}),w=dom.window;
 const user={id:'test',nombre:'Prueba',email:'test@example.invalid',tipo:'socio',estado:'pendiente',empresa};
 w.localStorage.setItem('chamba_user',JSON.stringify(user));w.setInterval=()=>{};
 w.eval(fs.readFileSync(path.join(__dirname,'../assets/pages/panel-cliente-0.js'),'utf8'));
 w.api=async()=>[user];for(const name of ['renderPerfil','cargarUbicaciones','cargarEspecialidades','cargarTodo'])w[name]=async()=>{};
 await w.onload();
 const notice=w.document.getElementById('revision-profesional-aviso');assert.equal(notice.hidden,false);assert.ok(notice.textContent.includes(empresa?'Empresa':'Socio'));assert.match(notice.textContent,/podés pedir servicios/);assert.equal(w.document.getElementById('solicitar-socio-card').hidden,true);dom.window.close();
 }
});

test('company hides and disables date of birth, switching back restores it',()=>{const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../registro.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/registro'}),w=dom.window;w.HTMLElement.prototype.scrollIntoView=function(){};w.Chamba={response:async()=>({json:async()=>[]})};w.eval(fs.readFileSync(path.join(__dirname,'../assets/pages/registro-0.js'),'utf8'));w.selectTipo('empresa');const input=w.document.getElementById('f-nacimiento');assert.equal(input.disabled,true);assert.equal(input.required,false);assert.equal(input.parentElement.hidden,true);w.selectTipo('cliente');assert.equal(input.disabled,false);assert.equal(input.required,true);dom.window.close();});
