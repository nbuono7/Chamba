import React,{useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {api} from '../api';
import {useApp} from '../state';
import {Button,Copy} from '../ui';
import {Check} from '../registration/fields';
import {money} from '../domain';
import type {Offer} from './model';
type Config={codigo_dias:number;retencion_horas:number;comision_bps:number;minimo_centavos:number};
export function Checkout({offer,done}:{offer:Offer;done:()=>void}){
 const app=useApp();const [open,setOpen]=useState(false),[accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const [config,setConfig]=useState<Config>();const lock=useRef(false);
 useEffect(()=>{if(!open)return;let active=true;api<Config>('/api/custodia/config',app.token).then(c=>{if(![c.codigo_dias,c.retencion_horas,c.comision_bps,c.minimo_centavos].every(v=>Number.isFinite(v)&&v>0))throw Error('Configuración inválida');if(active)setConfig({codigo_dias:c.codigo_dias,retencion_horas:c.retencion_horas,comision_bps:c.comision_bps,minimo_centavos:c.minimo_centavos});}).catch(()=>{if(active)setError('No pudimos cargar las condiciones. Volvé a abrir la contratación.');});return()=>{active=false;};},[open,app.token]);
 async function pay(){if(lock.current||!accepted||!config)return;lock.current=true;setBusy(true);try{await app.request(`/api/ofertas/${offer.id}/contratar`,{precio_esperado:Number(offer.precio_ofertado),condiciones:config,acepto_aviso:true,aviso_version:'custodia-v2'});app.refreshJobs();done();}catch(e){setError((e as Error).message+' Actualizá las ofertas antes de volver a intentar.');setAccepted(false);setConfig(undefined);}finally{setBusy(false);lock.current=false;}}
 if(!open)return <Button title="Contratar servicio" onPress={()=>{setOpen(true);setError('');setAccepted(false);}}/>;
 return <View style={{gap:14,padding:18,borderRadius:16,backgroundColor:app.colors.surface}}><Copy size={21}>Confirmar contratación</Copy><Copy>{offer.socio_nombre}</Copy><Copy size={26}>{money(Number(offer.precio_ofertado))}</Copy><Copy>Pago simulado: no se cobra dinero real.</Copy>{config&&<><Copy>El total queda en custodia. Entregá el código al terminar el trabajo. Si no se ingresa dentro de {config.codigo_dias} días corridos desde el pago, el total vuelve a tu saldo sin comisión.</Copy><Copy>Después del código tenés {config.retencion_horas} horas corridas para reclamar. Con un reclamo, el dinero queda congelado hasta la resolución administrativa. Sin reclamo, se libera el neto al profesional.</Copy><Copy>Una resolución administrativa cobra una única comisión del {config.comision_bps/100}% del total, mínimo {money(config.minimo_centavos/100)}, distribuida proporcionalmente entre las partes. La resolución cierra el reclamo en la plataforma.</Copy><Check label="Leí y acepto estas condiciones" value={accepted} onChange={setAccepted} disabled={busy}/></>}{!!error&&<Copy>{error}</Copy>}<Button title={busy?'Confirmando…':'Confirmar pago simulado'} disabled={busy||!accepted||!config} onPress={()=>void pay()}/><Button secondary title="Volver" disabled={busy} onPress={()=>{setOpen(false);setConfig(undefined);}}/></View>;
}
