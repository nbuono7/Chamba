import React, { useEffect, useState } from "react";
import { useApp } from "../state";
import { api } from "../api";
import { Button, Copy } from "../ui";
import { Folder } from "./Folder";
export function EmailSettings() {
 const { token }=useApp();const [enabled,setEnabled]=useState<boolean|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 useEffect(()=>{let active=true;api<{promociones:boolean}>("/api/preferencias/correos",token).then(r=>{if(active)setEnabled(r.promociones);}).catch(()=>{if(active)setMessage("No pudimos cargar la preferencia.");});return()=>{active=false;};},[token]);
 async function change(){setBusy(true);try{const r=await api<{promociones:boolean}>("/api/preferencias/correos",token,enabled===null?undefined:{promociones:!enabled});setEnabled(r.promociones);setMessage("Preferencia guardada.");}catch{setMessage("No se guardó el cambio. Intentá nuevamente.");}finally{setBusy(false);}}
 return <Folder title="Correos y promociones" icon="mail-outline"><Copy>Bonos, descuentos y novedades por email. Los códigos de acceso y avisos necesarios siguen habilitados.</Copy><Button disabled={busy} title={busy?"Guardando…":enabled===null?"Cargar preferencia":enabled?"Desactivar promociones por correo":"Activar promociones por correo"} onPress={()=>void change()}/>{!!message&&<Copy>{message}</Copy>}</Folder>;
}
