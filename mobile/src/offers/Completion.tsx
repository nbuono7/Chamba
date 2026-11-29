import React, {useRef,useState} from 'react';
import {View,Alert} from 'react-native';
import {useApp} from '../state';
import {Button,Copy} from '../ui';
import {Field} from '../registration/fields';
import type {Job} from '../domain';
export function Completion({job,refresh}:{job:Job;refresh:()=>void}){
const app=useApp(),lock=useRef(false);const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
if(job.estado!=='en_proceso')return null;
async function finish(){if(lock.current)return;lock.current=true;setBusy(true);try{await app.request(`/api/pedidos/${job.id}/verificar-codigo`,{codigo:code});setCode('');app.refreshJobs();refresh();}catch(e){setError((e as Error).message+' Actualizá el trabajo antes de reintentar.');}finally{lock.current=false;setBusy(false);}}
return <View style={{gap:14,padding:18,borderRadius:16,backgroundColor:app.colors.surface}}><Copy size={21}>Finalización del trabajo</Copy>{job.usuario_id===app.user?.id?<><Copy>Entregá este código sólo cuando el trabajo esté terminado.</Copy><Copy size={30}>{job.codigo_verificacion||'Actualizá el trabajo para consultar el código.'}</Copy></>:job.profesional_id===app.user?.id&&app.user?.estado==='aprobado'?<><Field label="Código del Cliente" value={code} onChangeText={v=>setCode(v.replace(/\D/g,'').slice(0,4))} keyboardType="number-pad" editable={!busy}/><Copy>Tenés hasta cuatro intentos.</Copy><Button title="Confirmar código" disabled={busy||code.length!==4} onPress={()=>Alert.alert('¿Terminaste el trabajo?','El chat pasará a modo lectura y comenzará el plazo para reclamos.',[{text:'Volver',style:'cancel'},{text:'Confirmar',onPress:()=>void finish()}])}/></>:null}<Copy muted>El código inicia el plazo de custodia para reclamos. No libera el dinero inmediatamente.</Copy>{!!error&&<Copy>{error}</Copy>}</View>;
}
