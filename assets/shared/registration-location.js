(() => {
 const input=document.getElementById('f-direccion');if(!input)return;
 let point=null;
 const area=document.createElement('div');
 area.innerHTML='<button type="button" class="address-search">Usar mi ubicación actual</button><p role="status" style="font-size:14px"></p><label hidden><input type="checkbox"> Confirmo que estoy en el domicilio que quiero registrar. Si completé la dirección, corresponde a este lugar.</label><button type="button" hidden>Ingresar otra dirección</button>';
 input.before(area);
 const button=area.querySelector('button'),status=area.querySelector('p'),label=area.querySelector('label'),check=area.querySelector('input'),other=area.querySelectorAll('button')[1];
 window.registrationLocation=()=>point&&check.checked?{...point}:null;
 other.onclick=()=>{point=null;check.checked=false;label.hidden=true;other.hidden=true;status.textContent='Ingresá y buscá la dirección que querés registrar.';input.focus();};
 button.onclick=()=>{
  point=null;check.checked=false;label.hidden=true;other.hidden=true;
  if(!navigator.geolocation){status.textContent='Este navegador no permite obtener la ubicación. Podés ingresar la dirección.';return;}
  button.disabled=true;status.textContent='Buscando tu ubicación…';
  navigator.geolocation.getCurrentPosition(async position=>{
   const {latitude:lat,longitude:lng,accuracy}=position.coords;
   button.disabled=false;
   if(accuracy>200){status.textContent='La ubicación es demasiado aproximada. Activá la ubicación precisa y volvé a intentar, preferentemente cerca de una ventana.';return;}
   point={lat,lng,accuracy};label.hidden=false;other.hidden=false;
   status.textContent='Ubicación obtenida. Confirmá tu domicilio y completá o corregí calle, número y localidad.';
   if(!input.value.trim())try{const response=await Chamba.response('https://chamba-backend-vurx.onrender.com/api/geocodificar-inverso?lat='+lat+'&lng='+lng);const r=await response.json();if(point&&point.lat===lat&&!input.value.trim()&&r.direccion)input.value=r.direccion;}catch{/* Coordinates remain usable without a street match. */}
  },error=>{button.disabled=false;status.textContent=error.code===1?'No tenemos permiso para acceder a tu ubicación. En Ajustes del celular, habilitá Localización y permití el acceso a este navegador. Después tocá “Usar mi ubicación actual” nuevamente.':'No pudimos obtener tu ubicación. Revisá que Localización esté activada y volvé a intentar.';},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 };
})();
