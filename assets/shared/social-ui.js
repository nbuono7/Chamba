'use strict';
(()=>{
 const base='https://chamba-backend-vurx.onrender.com';
 const request=(path,method='GET',body)=>Chamba.api(base,path,method,body);
 const money=n=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n);
 function dialog(title){const d=document.createElement('dialog');d.className='social-dialog';const back=document.createElement('button');back.type='button';back.className='social-back';back.setAttribute('aria-label','Volver');back.textContent='‹';back.addEventListener('click',()=>d.close());const h=document.createElement('h2');h.textContent=title;d.append(back,h);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;}
 const text=(box,message,tag='p')=>{const p=document.createElement(tag);p.textContent=message;box.append(p);return p;};
 async function competition(id){
  const d=dialog('Ofertas de otros socios');d.classList.add('competition-dialog');
  text(d,'Precios ofrecidos para este trabajo, incluidas las contraofertas.','p').className='competition-intro';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Actualizar precios';d.append(refresh);
  const status=text(d,'');status.setAttribute('role','status');const content=document.createElement('div');d.append(content);
  const load=async()=>{if(refresh.disabled)return;refresh.disabled=true;status.textContent='Consultando precios actuales…';content.replaceChildren();
   try{const rows=await request('/api/pedidos/'+encodeURIComponent(id)+'/ofertas-competencia');if(!d.open)return;
    const others=rows.filter(o=>!o.propia).sort((a,b)=>a.precio_ofertado-b.precio_ofertado),own=rows.find(o=>o.propia);
    const group=document.createElement('section');group.className='competition-group';text(group,'Otros socios · '+others.length+' ofertas','h3');
    const render=(o,label,parent)=>{const row=document.createElement('article');row.className='competition-row';const info=document.createElement('div');text(info,label,'h4');text(info,o.ultima_oferta_de==='cliente'?'Contraoferta del cliente · Pendiente de respuesta':'Oferta del socio · Pendiente de contratación','p');row.append(info);text(row,money(o.precio_ofertado),'strong').className='competition-price';parent.append(row);return row;};
    others.forEach((o,i)=>render(o,'Otro socio · Oferta '+(i+1),group));if(!others.length)text(group,'Todavía no hay ofertas de otros socios.');content.append(group);
    if(own){const box=document.createElement('section');box.className='competition-own';render(own,'Tu oferta actual',box);
     const edit=[...document.querySelectorAll('[data-pedido="'+id+'"]')].map(card=>card.querySelector('[data-editar-oferta]')).find(Boolean);
     if(edit){const button=document.createElement('button');button.type='button';button.textContent='Editar mi oferta';button.addEventListener('click',()=>{d.close();void editOffer(edit.dataset.editarOferta,own.precio_ofertado);});box.append(button);}content.append(box);}
    status.textContent='Precios actualizados · '+Chamba.formatDate(new Date(),'time');
   }catch(e){status.textContent=e.message+' Volvé a actualizar para consultar los precios vigentes.';}finally{refresh.disabled=false;}
  };refresh.addEventListener('click',()=>void load());await load();
 }
 async function editOffer(id,current){const d=dialog('Editar mi oferta');text(d,'Podés cambiar el precio mientras el Cliente no haya confirmado la contratación.');const label=document.createElement('label');label.textContent='Nuevo precio en pesos enteros';const input=document.createElement('input');input.type='text';input.inputMode='numeric';input.value=current||'';label.append(input);const submit=document.createElement('button');submit.type='button';submit.textContent='Guardar nuevo precio';const status=text(d,'');d.append(label,submit);submit.addEventListener('click',async()=>{const raw=input.value.trim(),v=Number(raw);if(!/^\d+$/.test(raw)||!Number.isSafeInteger(v)||v<=1000||v>100000000){status.textContent='Ingresá un monto entero mayor a $1.000 y hasta $100.000.000.';return;}submit.disabled=true;try{await request('/api/ofertas/'+encodeURIComponent(id)+'/contraoferta','POST',{nuevo_precio:v});d.close();if(typeof window.cargarTodo==='function')await window.cargarTodo();}catch(e){status.textContent=e.message+' Actualizá las ofertas antes de reintentar.';}finally{submit.disabled=false;}});}
 async function photos(id){const d=dialog('Fotos del problema');const status=text(d,'Cargando…');try{const urls=await request('/api/pedidos/'+encodeURIComponent(id)+'/fotos');status.textContent=urls.length?'':'Este pedido no tiene fotos.';urls.forEach((url,i)=>{const img=document.createElement('img');img.src=url;img.alt='Foto del problema '+(i+1);img.style.cssText='width:100%;height:auto;border-radius:12px;margin:8px 0';d.append(img);});}catch(e){status.textContent=e.message;}}
 async function history(id){const d=dialog('Conversación finalizada');text(d,'Sólo lectura. Este trabajo ya terminó.');const status=text(d,'Cargando…');const messages=document.createElement('div');d.append(messages);const older=document.createElement('button');older.type='button';older.textContent='Ver mensajes anteriores';older.hidden=true;d.insertBefore(older,messages);let before;
 const load=async()=>{older.disabled=true;try{const page=await request('/api/mensajes/'+encodeURIComponent(id)+'?page=true'+(before?'&before='+encodeURIComponent(before):''));if(page.reset){status.textContent='La conversación cambió. Volvé a abrirla.';older.hidden=true;return;}const chunk=document.createElement('div');page.messages.forEach(m=>{const item=document.createElement('article');text(item,m.autor||'Usuario','strong');text(item,m.contenido);chunk.append(item);});messages.prepend(chunk);status.textContent=messages.textContent?'':'No hay mensajes.';before=page.next_before;older.hidden=!before;if(d.open&&!document.hidden&&page.messages.length)await request('/api/mensajes/'+id+'/leidos','POST',{ids:page.messages.map(m=>m.id)}).then(()=>document.dispatchEvent(new Event('chamba-notifications-read'))).catch(()=>{});}catch(e){status.textContent=e.message;}finally{older.disabled=false;}};older.addEventListener('click',()=>void load());await load();}
 document.addEventListener('click',event=>{const photo=event.target.closest('[data-fotos]');if(photo)void photos(photo.dataset.fotos);const old=event.target.closest('[data-historial]');if(old)void history(old.dataset.historial);const compete=event.target.closest('[data-competencia]');if(compete)void competition(compete.dataset.competencia);const edit=event.target.closest('[data-editar-oferta]');if(edit)void editOffer(edit.dataset.editarOferta,edit.dataset.precio);});
 window.ChambaFocusNotice=()=>{
  const q=new URLSearchParams(location.search),id=q.get('pedido');if(!/^[0-9a-f-]{36}$/i.test(id||''))return;
  const card=(q.get('vista')==='chat'?document.getElementById('chat-'+id)?.closest('.trabajo-card'):null)||document.querySelector(`[data-pedido="${id}"]`);
  if(!card){Chamba.notice('Este trabajo ya no está disponible en tu panel.');return;}
  const section=card.closest('.subpage')?.id||'';
  if(section.startsWith('sub-serv-'))window.irAServicio(section.slice(9));
  else if(section.startsWith('sub-trab-'))window.irATrabajos(section.slice(9));
  else if(section.startsWith('sub-'))window.irATrabajos(section.slice(4));
  card.scrollIntoView({block:'center',behavior:'smooth'});
  if(q.get('vista')==='chat'){
   const old=card.querySelector('[data-historial]');if(old)old.click();
   else if(window.cargarMensajes)void window.cargarMensajes(id);
  }
  window.history.replaceState(null,'',location.pathname+location.hash);
 };
 function noticeLink(n){
  if(n.reclamo_id)return '/reclamos?reclamo='+encodeURIComponent(n.reclamo_id);
  if(!n.pedido_id)return null;
  let u;try{u=JSON.parse(localStorage.getItem('chamba_user'));}catch{return null;}
  return (u?.tipo==='socio'&&u.estado==='aprobado'?'/panel-socio':'/panel-cliente')+'?pedido='+encodeURIComponent(n.pedido_id)+'&vista='+(n.destino==='chat'?'chat':'pedido');
 }
 document.addEventListener('DOMContentLoaded',()=>{
 const host=document.querySelector('.topbar-right,.topbar');if(!host)return;const bell=document.createElement('button');bell.type='button';bell.className='social-bell';bell.setAttribute('aria-label','Notificaciones');bell.textContent='♧';
 // Inline SVG built from fixed markup: no user data.
 bell.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
 const badge=document.createElement('span');badge.className='social-unread';badge.hidden=true;bell.append(badge);host.prepend(bell);
 const count=async()=>{try{const notes=await request('/api/notificaciones');const n=notes.filter(x=>!x.leida_at).length;badge.textContent=String(n);badge.hidden=!n;}catch{}};
 bell.addEventListener('click',async()=>{const d=dialog('Notificaciones');const status=text(d,'Cargando…');try{const notes=await request('/api/notificaciones');status.textContent=notes.length?'Los avisos desaparecen de esta lista a las 48 horas.':'No tenés notificaciones de las últimas 48 horas.';notes.forEach(n=>{const item=document.createElement('article');item.className='social-note'+(n.leida_at?' is-read':' is-unread');text(item,n.titulo,'h3');text(item,n.mensaje);text(item,Chamba.formatDate(n.created_at, 'datetime'),'small');const target=noticeLink(n);if(target){const open=document.createElement('button');open.type='button';open.textContent=n.destino==='chat'?'Abrir conversación':n.reclamo_id?'Ver reclamo':'Ver trabajo';open.addEventListener('click',async()=>{open.disabled=true;try{await request('/api/notificaciones/'+n.id+'/leida','POST',{});location.assign(target);}catch(e){open.disabled=false;status.textContent=e.message;}});item.append(open);}if(!n.leida_at){const mark=document.createElement('button');mark.type='button';mark.textContent='Marcar como leída';mark.addEventListener('click',async()=>{mark.disabled=true;try{await request('/api/notificaciones/'+n.id+'/leida','POST',{});mark.remove();item.classList.remove('is-unread');item.classList.add('is-read');text(item,'Leída','small');void count();}catch(e){mark.disabled=false;status.textContent=e.message;}});item.append(mark);}d.append(item);});}catch(e){status.textContent=e.message;}});
 document.addEventListener('chamba-notifications-read',()=>void count());
 void count();setInterval(()=>{if(!document.hidden)void count();},60000);
 });
})();
