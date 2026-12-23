/* Conversation stays in this mounted view; no automatic orders or persistent chat storage. */
(function(){
 const base='https://chamba-backend-vurx.onrender.com';
 function mount(host,{mode='pedido',description='',service='',photos=[],onUse}={}){
  let history=[],last,busy=false,images=[...photos];
  host.replaceChildren();host.classList.add('ai-guide');
  const intro=document.createElement('p');intro.textContent=mode==='ayuda'?'Contame qué pasa. Podemos revisar lo sencillo y ver si necesitás un profesional.':'Te ayudo a entender el problema y preparar la Changa.';
  const privacy=document.createElement('small');privacy.textContent='Orientación con IA de OpenAI. Se envían tu consulta y las fotos que adjuntes. No incluyas datos privados. No reemplaza una revisión profesional.';
  const log=document.createElement('div');log.className='ai-messages';log.setAttribute('role','log');log.setAttribute('aria-live','polite');
  const label=document.createElement('label');label.textContent='Tu mensaje';
  const input=document.createElement('textarea');input.maxLength=6000;input.rows=3;input.value=description;input.placeholder='Por ejemplo: el aire enciende pero no enfría';label.append(input);
  const count=document.createElement('small');
  const upload=document.createElement('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp';upload.multiple=true;upload.setAttribute('aria-label','Agregar fotos del problema');
  const clearPhotos=document.createElement('button');clearPhotos.type='button';clearPhotos.textContent='Quitar fotos';
  const error=document.createElement('p');error.setAttribute('role','alert');
  const send=document.createElement('button');send.type='button';send.textContent='Enviar';
  const use=document.createElement('button');use.type='button';use.textContent=mode==='ayuda'?'Preparar pedido de ayuda profesional':'Usar resumen en mi pedido';use.hidden=true;
  const reset=document.createElement('button');reset.type='button';reset.textContent='Nueva consulta';
  function counts(){count.textContent=images.length?`${images.length} foto(s) adjunta(s)`:'Hasta 4 fotos, 8 MB cada una.';clearPhotos.hidden=!images.length;}
  function line(who,message){const p=document.createElement('p');p.className=who==='user'?'ai-user':'ai-bot';p.textContent=(who==='user'?'Vos: ':'ChamBA: ')+message;log.append(p);}
  function loading(value){busy=value;send.disabled=value;use.disabled=value;reset.disabled=value;input.disabled=value;upload.disabled=value;clearPhotos.disabled=value;send.textContent=value?'Pensando…':'Enviar';}
  upload.addEventListener('change',async()=>{if(busy)return;loading(true);error.textContent='';try{for(const file of upload.files){if(images.length>=4)throw Error('Máximo 4 fotos.');if(file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Elegí JPG, PNG o WEBP de hasta 8 MB.');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('No pudimos leer la foto.'));r.readAsDataURL(file);});images.push(data);}}catch(e){error.textContent=e.message;}finally{upload.value='';counts();loading(false);}});
  clearPhotos.onclick=()=>{if(!busy){images=[];counts();}};
  send.onclick=async()=>{if(busy)return;const message=input.value.trim();if(!message&&!images.length)return;if(!localStorage.getItem('chamba_token')){error.textContent='Ingresá a tu cuenta para consultar.';return;}if(history.length>=24){error.textContent='Llegamos al límite de esta consulta. Podés usar el resumen o iniciar otra.';return;}
   loading(true);error.textContent='';
   try{const r=await Chamba.api(base,'/api/ia/conversar','POST',{modo:mode,servicio:service,descripcion:message||'Te comparto una foto.',fotos:images.map(x=>x.split(',')[1]),historial:history});
    if(!r||typeof r.respuesta!=='string'||typeof r.pregunta!=='string'||typeof r.resumen!=='string')throw Error('No recibimos una respuesta válida.');
    const answer=r.respuesta+(r.pregunta?'\n\n'+r.pregunta:'');line('user',message||'Foto del problema');line('assistant',answer);history.push({role:'user',content:message||'Foto del problema'},{role:'assistant',content:answer});last=r;input.value='';use.hidden=!r.resumen.trim();if(r.estado==='riesgo')log.lastChild.classList.add('ai-risk');
   }catch(e){error.textContent=e.message+' Podés continuar sin IA.';}finally{loading(false);if(host.isConnected)input.focus();}
  };
  use.onclick=async()=>{if(busy||!last||!onUse)return;loading(true);try{await onUse(last,[...images]);}catch(e){error.textContent=e.message;}finally{loading(false);}};
  reset.onclick=()=>{if(busy)return;history=[];last=null;log.replaceChildren();use.hidden=true;input.value='';images=[];counts();error.textContent='';};
  host.append(intro,privacy,log,label,upload,count,clearPhotos,error,send,use,reset);counts();
 }
 window.ChambaGuide={mount};
})();
