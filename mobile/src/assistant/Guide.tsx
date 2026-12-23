import React, {useRef, useState} from 'react';
import {View} from 'react-native';
import {useApp} from '../state';
import {Button,Copy} from '../ui';
import {Field} from '../registration/fields';
import {pickUpload} from '../registration/files';
import type {Upload} from '../registration/model';
export type Guidance={respuesta:string;pregunta:string;resumen:string;profesional:string;urgencia:'Alta'|'Media'|'Baja';estado:'preguntando'|'orientacion'|'riesgo'|'resuelto'};
type Message={role:'user'|'assistant';content:string};
export function Guide({mode='pedido',description='',service='',photos=[],onUse}:{mode?:'pedido'|'ayuda';description?:string;service?:string;photos?:Upload[];onUse:(r:Guidance,photos:Upload[])=>void}){
 const app=useApp();const [messages,setMessages]=useState<Message[]>([]),[message,setMessage]=useState(description),[images,setImages]=useState(photos),[last,setLast]=useState<Guidance>(),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 async function send(){if(lock.current||(!message.trim()&&!images.length))return;if(!app.user){app.setLogin(true);return;}if(messages.length>=24){setError('Llegamos al límite de esta consulta. Usá el resumen o iniciá otra.');return;}lock.current=true;setBusy(true);setError('');try{
 const text=message.trim()||'Te comparto una foto.';
 const r=await app.request<Guidance>('/api/ia/conversar',{modo:mode,servicio:service,descripcion:text,fotos:images.map(x=>x.data),historial:messages});
 if(!r||typeof r.respuesta!=='string'||typeof r.pregunta!=='string'||typeof r.resumen!=='string')throw Error('No recibimos una respuesta válida.');
 setMessages([...messages,{role:'user',content:text},{role:'assistant',content:r.respuesta+(r.pregunta?'\n\n'+r.pregunta:'')}]);setMessage('');setLast(r);
 }catch(e){setError((e as Error).message+' Podés continuar sin IA.');}finally{lock.current=false;setBusy(false);}}
 return <View style={{gap:14,padding:16,borderWidth:1,borderColor:app.colors.line,borderRadius:16}}>
 <Copy size={21}>{mode==='ayuda'?'Consultá a ChamBA':'Ayudame a identificar el problema'}</Copy>
 <Copy muted>Orientación con IA de OpenAI. Se envían tu consulta y las fotos adjuntas. No incluyas datos privados. No reemplaza una revisión profesional.</Copy>
 {messages.map((m,i)=><View key={i} style={{padding:12,borderRadius:12,backgroundColor:app.colors.surface,marginLeft:m.role==='user'?16:0}}><Copy>{m.role==='user'?'Vos':'ChamBA'}: {m.content}</Copy></View>)}
 <Field label="Tu mensaje" value={message} onChangeText={setMessage} multiline maxLength={6000} editable={!busy}/>
 <Copy>{images.length} de 4 fotos adjuntas</Copy>
 <Button secondary title="Agregar foto" disabled={busy||images.length>=4} onPress={()=>{if(lock.current)return;lock.current=true;setBusy(true);void pickUpload(false).then(p=>{if(p)setImages(xs=>[...xs,p].slice(0,4));}).catch(e=>setError(e.message)).finally(()=>{lock.current=false;setBusy(false);});}}/>
 {!!images.length&&<Button secondary title="Quitar fotos" disabled={busy} onPress={()=>setImages([])}/>}
 {!!error&&<Copy>{error}</Copy>}
 <Button title={busy?'Pensando…':'Enviar'} disabled={busy||(!message.trim()&&!images.length)} onPress={()=>void send()}/>
 {!!last?.resumen&&<Button secondary title={mode==='ayuda'?'Preparar pedido de ayuda profesional':'Usar resumen en mi pedido'} disabled={busy} onPress={()=>onUse(last,images)}/>}
 <Button secondary title="Nueva consulta" disabled={busy} onPress={()=>{setMessages([]);setLast(undefined);setMessage('');setImages([]);setError('');}}/>
 </View>;
}
