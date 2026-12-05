'use strict';
const {changaCopy}=require('./lib/changa-copy.cjs');
const BASE='https://exp.host/--/api/v2/push/';
async function dispatchPush({db,fetch,accessToken}){
 const rows=await db('rpc/chamba_push_claim','POST',{});
 const ack=(row,state,ticket,error,disable=false)=>db('rpc/chamba_push_ack','POST',{p_id:row.id,p_lease:row.lease,p_state:state,p_ticket:ticket||null,p_error:error||null,p_disable:disable});
 async function post(path,body){
  const response=await fetch(BASE+path,{method:'POST',headers:{'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Expo HTTP '+response.status);
  const result=await response.json();if(!result.data)throw Error('Expo response missing data');return result.data;
 }
 const sends=rows.filter(r=>r.estado==='pendiente'),receipts=rows.filter(r=>r.estado==='recibo');
 if(sends.length){
  let tickets;
  try{tickets=await post('send',sends.map(r=>({to:r.token,title:changaCopy(r.push_titulo)||'ChamBA',body:changaCopy(r.push_mensaje)||'Tenés una nueva notificación. Abrí ChamBA para verla.',sound:'default',channelId:'chamba',data:{notificacion_id:r.notificacion_id,usuario_id:r.usuario_id}})));if(!Array.isArray(tickets)||tickets.length!==sends.length)throw Error('Invalid Expo tickets');}
  catch{for(const r of sends)await ack(r,'pendiente',null,'No se pudo confirmar el envío.');}
  if(tickets&&Array.isArray(tickets)&&tickets.length===sends.length)for(let i=0;i<sends.length;i++){
   const t=tickets[i],code=t?.details?.error;
   if(t?.status==='ok'&&typeof t.id==='string')await ack(sends[i],'recibo',t.id);
   else await ack(sends[i],['DeviceNotRegistered','MessageTooBig','InvalidCredentials'].includes(code)?'fallido':'pendiente',null,code||'Ticket inválido',code==='DeviceNotRegistered');
  }
 }
 if(receipts.length){
  let result;try{result=await post('getReceipts',{ids:receipts.map(r=>r.ticket)});}catch{}
  for(const r of receipts){const receipt=result?.[r.ticket],code=receipt?.details?.error;
   if(receipt?.status==='ok')await ack(r,'entregado');
   else if(receipt?.status==='error')await ack(r,code==='MessageRateExceeded'?'pendiente':'fallido',null,code||'Recibo rechazado',code==='DeviceNotRegistered');
   else await ack(r,'recibo',null,'Recibo todavía no disponible.');
  }
 }
 return {procesados:rows.length};
}
module.exports={dispatchPush};
