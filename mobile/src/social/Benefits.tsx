import React,{useEffect,useState} from 'react';
import {View} from 'react-native';
import {useApp} from '../state';
import {api} from '../api';
import {Folder} from './Folder';
import {Field} from '../registration/fields';
import {Copy,Button} from '../ui';
import {money} from '../domain';
import {Referrals} from './Referrals';
type Campaign={id:string;codigo:string;destinatario:string;mensaje:string;porcentaje:number;minimo_centavos:number;inicio:string;fin:string;estado:string;uso:string|null};
type Data={items:Campaign[];profesional_activo:string|null};
export function Benefits(){
 const app=useApp(),userId=app.user?.id;const [data,setData]=useState<Data>(),[code,setCode]=useState(''),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{if(!userId)return;let active=true;api<Data>('/api/promociones',app.token).then(r=>{if(active){setData(r);setNow(Date.now());setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[userId,app.token,revision]);
 if(!app.user)return null;const professional=app.user.tipo==='socio';
 async function activate(value:string){if(busy)return;setBusy(true);try{await app.request('/api/promociones/activar-profesional',{codigo:value.trim().toUpperCase()});setRevision(r=>r+1);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <Folder title="Códigos y bonos" icon="pricetag-outline"><Copy muted>Los códigos de cliente se aplican antes de pagar. Los beneficios profesionales descuentan comisión y no son dinero retirable.</Copy>
 {professional&&<Referrals/>}
 {professional&&<><Copy>Beneficio profesional seleccionado: {data?.items.find(c=>c.id===data.profesional_activo)?.codigo||'ninguno'}</Copy><Field label="Código profesional" value={code} onChangeText={setCode} maxLength={12} autoCapitalize="characters" editable={!busy}/><Button title="Activar para el próximo trabajo" disabled={busy||!code.trim()} onPress={()=>void activate(code)}/><Button secondary title="Desactivar beneficio" disabled={busy} onPress={()=>void activate('')}/><Copy muted>Si el descuento del cliente deja poco margen, tu beneficio sigue disponible para otro trabajo.</Copy></>}
 <Button secondary title="Actualizar beneficios" onPress={()=>setRevision(r=>r+1)}/>{!!error&&<Copy>{error}</Copy>}{data?.items.length===0&&<Copy>Todavía no tenés códigos asignados.</Copy>}
 {data?.items.map(c=><View key={c.id} style={{gap:8,paddingVertical:16,borderTopWidth:1,borderTopColor:app.colors.line}}><Copy size={20}>{c.codigo} · {c.porcentaje}%</Copy><Copy>{c.mensaje}</Copy><Copy muted>Trabajo mínimo: {money(c.minimo_centavos/100)} · {c.destinatario==='cliente'?'Descuento al pagar':c.destinatario==='todos'?'Beneficio según el rol':'Comisión profesional'}</Copy><Copy muted>{new Date(c.inicio).toLocaleDateString('es-AR')} — {new Date(c.fin).toLocaleDateString('es-AR')}</Copy><Copy>{c.uso||(Date.parse(c.fin)<=now?'Vencido':Date.parse(c.inicio)>now?'Próximamente':c.estado)}</Copy></View>)}</Folder>;
}
