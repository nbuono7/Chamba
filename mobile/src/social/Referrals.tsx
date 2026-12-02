import React,{useEffect,useState} from 'react';
import {View,Share} from 'react-native';
import {api} from '../api';
import {useApp} from '../state';
import {Copy,Button} from '../ui';
import {money} from '../domain';
type Invitation={codigo:string;mensaje:string;bono_centavos:number;max_referidos:number;inscriptos:number;acreditados:number;inicio:string;fin:string;estado:string};
type ReferralData={disponible_centavos:number;reservado_centavos:number;utilizado_centavos:number;invitaciones:Invitation[]};
export function Referrals(){
 const app=useApp();const [data,setData]=useState<ReferralData>(),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;api<ReferralData>('/api/referidos',app.token).then(r=>{if(active){setData(r);setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[app.token,revision]);
 async function share(i:Invitation){try{await Share.share({message:'Registrate como Socio o Empresa en ChamBA con mi invitación: https://chamba-vert.vercel.app/registro?ref='+i.codigo+' . Si te registrás desde la app, ingresá el código '+i.codigo+'.'});}catch(e){setError((e as Error).message);}}
 return <View style={{gap:12,paddingBottom:20,borderBottomWidth:1,borderBottomColor:app.colors.line}}><Copy size={20}>Invitaciones y crédito</Copy>{data&&<><Copy>Disponible: {money(data.disponible_centavos/100)}</Copy><Copy muted>Reservado: {money(data.reservado_centavos/100)} · Usado: {money(data.utilizado_centavos/100)}</Copy></>}<Copy muted>Descuenta comisiones futuras dentro del margen disponible del 13%. No se puede retirar como dinero.</Copy>{!!error&&<Copy>{error}</Copy>}{data?.invitaciones.map(i=><View key={i.codigo} style={{gap:8,paddingVertical:12}}><Copy>{i.mensaje}</Copy><Copy>Bono: {money(i.bono_centavos/100)} · Código: {i.codigo}</Copy><Copy muted>{i.estado} · {new Date(i.inicio).toLocaleDateString('es-AR')} a {new Date(i.fin).toLocaleDateString('es-AR')}</Copy><Copy muted>{i.inscriptos}/{i.max_referidos} registros · {i.acreditados} bonos acreditados</Copy><Button secondary title="Compartir invitación" onPress={()=>void share(i)}/></View>)}{data?.invitaciones.length===0&&<Copy muted>Todavía no tenés campañas de referidos asignadas.</Copy>}<Copy muted>El invitado debe ser nuevo, ser aprobado y completar un trabajo con fondos liberados. Un trabajo contratado por quien lo invitó no cuenta. Las inscripciones válidas conservan el premio aunque la campaña se pause o venza.</Copy><Button secondary title="Actualizar crédito" onPress={()=>setRevision(v=>v+1)}/></View>;
}
