import {ClaimDetail} from "./ClaimDetail";
import {Withdrawal} from "./Withdrawal";
import {ClaimForm} from "./ClaimForm";
import React,{useEffect,useState} from 'react';
import {View} from 'react-native';
import {api} from '../api';
import {useApp} from '../state';
import {Copy,Button} from '../ui';
import {money} from '../domain';
import {Folder} from './Folder';
type Movement={id:string;centavos:number;motivo:string;created_at:string};
type Claim={id:string;tipo:string;estado:string;descripcion:string;resolucion?:string;descargo?:string;contra_id?:string;descargo_at?:string;descargo_hasta?:string};
export function AccountActivity({onBalanceChange}:{onBalanceChange:()=>void}){const [now,setNow]=useState<number>(()=>Date.now());useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);const {token,colors,user}=useApp();const [form,setForm]=useState<string|undefined>();const [rows,setRows]=useState<Movement[]>([]),[claims,setClaims]=useState<Claim[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
useEffect(()=>{let active=true;Promise.all([api<{movimientos:Movement[]}>('/api/saldo',token),api<Claim[]>('/api/reclamos',token)]).then(([w,c])=>{if(active){setRows(w.movimientos);setClaims(c);setError('');}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[token,revision]);
if(form?.startsWith("detail:"))return <ClaimDetail key={form} id={form.slice(7)} done={()=>setForm(undefined)}/>;
if(form==="withdraw")return <Withdrawal done={()=>{setForm(undefined);setLoading(true);setRevision(n=>n+1);onBalanceChange();}}/>;
if(form)return <ClaimForm key={form} claimId={form==='new'?undefined:form} done={()=>{setForm(undefined);setLoading(true);setRevision(n=>n+1);}}/>;
return <View style={{gap:16}}><Button secondary title={loading?'Actualizando…':'Actualizar movimientos y reclamos'} disabled={loading} onPress={()=>{setLoading(true);setRevision(n=>n+1);}}/>{!!error&&<Copy>{error}</Copy>}<Folder title="Movimientos" icon="receipt-outline">{!loading&&!error&&!rows.length&&<Copy>Todavía no hay movimientos.</Copy>}{rows.map(m=><View key={m.id} style={{gap:6,paddingVertical:12,borderBottomWidth:1,borderColor:colors.line}}><Copy>{m.motivo.replaceAll('_',' ')}</Copy><Copy size={22}>{money(Number(m.centavos)/100)}</Copy><Copy muted>{new Date(m.created_at).toLocaleString('es-AR')}</Copy></View>)}</Folder><Folder title="Mis reclamos" icon="document-text-outline">{!loading&&!error&&!claims.length&&<Copy>No tenés reclamos.</Copy>}{claims.map(c=><View key={c.id} style={{gap:8,paddingVertical:12,borderBottomWidth:1,borderColor:colors.line}}><Copy size={19}>{c.tipo==='dinero'?'Reclamo de dinero':'Reclamo de conducta'}</Copy><Copy muted>{c.estado.replaceAll('_',' ')}</Copy><Copy>{c.descripcion}</Copy><Button secondary title="Ver detalle e imágenes" onPress={()=>setForm(`detail:${c.id}`)}/>{!!c.descargo&&<Copy>Descargo: {c.descargo}</Copy>}{!!c.resolucion&&<Copy>Resolución: {c.resolucion}</Copy>}{c.contra_id===user?.id&&!c.descargo_at&&c.estado!=="finalizado"&&!!c.descargo_hasta&&Date.parse(c.descargo_hasta)>now&&<Button secondary title="Presentar descargo" onPress={()=>setForm(c.id)}/>}</View>)}<Button secondary title="Crear reclamo" onPress={()=>setForm("new")}/></Folder><Button secondary title="Retirar saldo simulado" onPress={()=>setForm("withdraw")}/></View>;
}
