(function(){
 const host=document.getElementById('ai-chat');
 if(!localStorage.getItem('chamba_token')){document.getElementById('ai-login').hidden=false;host.hidden=true;return;}
 ChambaGuide.mount(host,{mode:'ayuda',onUse:async(r,photos)=>{
  await Chamba.saveDraftPhotos(photos);
  sessionStorage.setItem('chamba_request_draft',JSON.stringify({servicio:r.profesional,descripcion:r.resumen}));
  let user;try{user=JSON.parse(localStorage.getItem('chamba_user'));}catch{}
  location.href=user?.tipo==='socio'?'/panel-socio':'/panel-cliente';
 }});
})();
