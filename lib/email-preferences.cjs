const crypto=require('node:crypto');
const base='https://chamba-backend-vurx.onrender.com/api/correos/baja';
function signature(id,email,secret){if(!secret)throw Error('Falta clave de firma');return crypto.createHmac('sha256',secret).update('marketing-unsubscribe-v1:'+id+':'+email.trim().toLowerCase()).digest('hex');}
function valid(id,email,token,secret){if(typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))return false;return crypto.timingSafeEqual(Buffer.from(signature(id,email,secret)),Buffer.from(token));}
function url(id,email,secret){return base+'?usuario='+encodeURIComponent(id)+'&token='+signature(id,email,secret);}
const promotional=n=>String(n.clave||'').startsWith('promo:')||String(n.clave||'').startsWith('promo-email:');
async function deliverNotice(n,{db,mailer,secret}){
 const [u]=await db(`usuarios?id=eq.${n.usuario_id}&select=email`);if(!u?.email)throw Error('Destinatario no disponible');
 if(promotional(n)){
  const [pref]=await db(`preferencias_correo?usuario_id=eq.${n.usuario_id}&select=promociones`);
  if(pref?.promociones!==true)return 'omitido';
  const campaign=String(n.clave).split(':')[1];
  const [c]=await db(`promociones?id=eq.${campaign}&select=estado,inicio,fin`);
  if(!c||c.estado!=='activa'||Date.parse(c.fin)<=Date.now())return 'omitido';
  if(Date.parse(c.inicio)>Date.now())throw Error('Campaña aún no vigente');
  await mailer.emailPromocion(u.email,n.titulo,n.mensaje,n.id,url(n.usuario_id,u.email,secret));
 }else await mailer.emailEvento(u.email,n.titulo,n.mensaje,n.id);
 return 'enviado';
}
module.exports={signature,valid,url,promotional,deliverNotice};
