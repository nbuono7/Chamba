'use strict';
(()=>{
 const form=document.getElementById('promo-preview-form'),select=document.getElementById('promo-porcentaje'),result=document.getElementById('promo-preview-result');
 if(!form)return;
 for(let n=1;n<=100;n++){const option=document.createElement('option');option.value=String(n);option.textContent=n+'%'+(n>13?' — bloqueado':'');option.disabled=n>13;select.append(option);}
 select.value='13';
 form.addEventListener('submit',async event=>{
  event.preventDefault();const button=form.querySelector('button');if(button.disabled)return;button.disabled=true;result.textContent='Calculando…';
  try {
   const data=new FormData(form),r=await Chamba.api('https://chamba-backend-vurx.onrender.com','/api/admin/promociones/simular','POST',{total_centavos:Number(data.get('total'))*100,porcentaje:Number(data.get('porcentaje')),credito_centavos:Number(data.get('credito'))*100});
   const fmt=v=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(v/100);
   const rows=[['Cliente paga',r.cliente_paga_centavos],['Socio recibe',r.socio_recibe_centavos],['Reserva para procesador (estimada)',r.reserva_procesador_centavos],['ChamBA conserva después de la reserva',r.chamba_disponible_centavos],['Descuento al cliente',r.descuento_cliente_centavos],['Crédito del socio aplicado',r.credito_socio_aplicado_centavos],['Crédito restante para otros trabajos',r.credito_socio_restante_centavos],['Fondos propios utilizados',r.fondos_propios_centavos]];
   const dl=document.createElement('dl');dl.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px 24px;margin-top:20px';
   for(const [label,value]of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=fmt(value);dd.style.margin='0';dl.append(dt,dd);}result.replaceChildren(dl);
  }catch(e){result.textContent=e.message||'No pudimos calcular la distribución.';}finally{button.disabled=false;}
 });
})();
