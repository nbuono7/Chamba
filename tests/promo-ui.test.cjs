const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {JSDOM}=require('jsdom');
test('admin simulator locks 14–100%, submits integer cents and shows capped credit without mutation',async()=>{
 const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'../admin.html'),'utf8'),{runScripts:'outside-only',url:'https://example.invalid/admin'}),w=dom.window,calls=[];
 w.Chamba={api:async(...args)=>{calls.push(args);return {cliente_paga_centavos:8700000,socio_recibe_centavos:8200000,reserva_procesador_centavos:500000,chamba_disponible_centavos:0,descuento_cliente_centavos:1300000,credito_socio_aplicado_centavos:0,credito_socio_restante_centavos:3000000,fondos_propios_centavos:0};}};
 try{w.eval(fs.readFileSync(path.join(__dirname,'../assets/pages/admin-promociones.js'),'utf8'));const form=w.document.getElementById('promo-preview-form'),select=w.document.getElementById('promo-porcentaje');assert.equal(select.options.length,100);for(const o of select.options)assert.equal(o.disabled,Number(o.value)>13);
 form.elements.credito.value='30000';form.dispatchEvent(new w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,0));assert.equal(calls[0][1],'/api/admin/promociones/simular');assert.deepEqual(JSON.parse(JSON.stringify(calls[0][3])),{total_centavos:10000000,porcentaje:13,credito_centavos:3000000});assert.equal(w.document.querySelectorAll('#promo-preview-result dt').length,8);assert.equal(form.querySelector('button').disabled,false);
 }finally{dom.window.close();}
});
