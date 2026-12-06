(() => {
 const profile=document.getElementById('page-mi-perfil');if(!profile)return;
 const section=document.createElement('details');section.style.cssText='margin:20px 0;padding:20px;border:1px solid #ccc;border-radius:14px';
 section.innerHTML='<summary>Correos y promociones</summary><p>Elegí si querés recibir bonos, descuentos y novedades por email. Los códigos de acceso y avisos necesarios seguirán habilitados.</p><label><input type="checkbox" disabled> Recibir promociones por correo</label><p role="status"></p>';
 profile.append(section);const input=section.querySelector('input'),status=section.querySelector('[role=status]');
 const api=(body)=>Chamba.api('https://chamba-backend-vurx.onrender.com','/api/preferencias/correos',body?'POST':'GET',body);
 section.addEventListener('toggle',async()=>{if(!section.open)return;input.disabled=true;try{const r=await api();input.checked=r.promociones;status.textContent='';}catch{status.textContent='No pudimos cargar la preferencia. Cerrá y volvé a abrir esta sección.';return;}input.disabled=false;});
 input.addEventListener('change',async()=>{const value=input.checked;input.disabled=true;try{const r=await api({promociones:value});input.checked=r.promociones;status.textContent='Preferencia guardada.';}catch{input.checked=!value;status.textContent='No se guardó el cambio. Intentá de nuevo.';}finally{input.disabled=false;}});
})();
