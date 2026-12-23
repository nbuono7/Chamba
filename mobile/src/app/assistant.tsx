import React,{useState} from 'react';
import {Page,Copy} from '../ui';
import {Guide,type Guidance} from '../assistant/Guide';
import {NewRequest} from '../requests/NewRequest';
import type {Upload} from '../registration/model';
export default function Assistant(){
 const [draft,setDraft]=useState<{r:Guidance;photos:Upload[]}>();
 return <Page><Copy>Podemos revisar lo sencillo sin obligación de contratar.</Copy><Guide mode="ayuda" onUse={(r,photos)=>setDraft({r,photos})}/>{draft&&<NewRequest service={draft.r.profesional} initialDescription={draft.r.resumen} initialPhotos={draft.photos} close={()=>setDraft(undefined)}/>}</Page>;
}
