import React, { useEffect, useState } from "react";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import { api } from "../api";
import { useApp } from "../state";
import { Page, Copy, Button, SignInPrompt } from "../ui";
import { Chat } from "../social/Chat";
import { ClaimDetail } from "../social/ClaimDetail";
import { OfferDetail } from "../offers/OfferDetail";
import type { Job } from "../domain";
type Notice = { id:string; titulo:string; mensaje:string; destino?:string; pedido_id?:string; reclamo_id?:string };
export default function Activity() {
  const { notice } = useLocalSearchParams<{notice:string}>();
  const pathname = usePathname();
  const { user } = useApp();
  return <ActivityContent key={`${user?.id}:${notice}:${pathname}`} />;
}
function ActivityContent() {
  const { notice } = useLocalSearchParams<{notice:string}>();
  const pathname = usePathname();
  const { user, token, refreshNotifications } = useApp();
  const [result, setResult] = useState<{notice:Notice; job?:Job}>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!token || pathname !== "/activity") return;
    let active = true;
    void (async () => {
      const n = await api<Notice>("/api/notificaciones/" + encodeURIComponent(notice), token);
      let job:Job | undefined;
      if (n.pedido_id && n.destino !== "reclamo") {
        const jobs = await api<Job[]>(n.destino === "chat" ? "/api/conversaciones" : "/api/pedidos", token);
        job = jobs.find(j => j.id === n.pedido_id);
        if (!job) throw Error("Este trabajo ya no está disponible para tu cuenta.");
      }
      if (!active) return;
      setResult({notice:n,job});
      await api("/api/notificaciones/" + n.id + "/leida", token, {});
      if (active) refreshNotifications();
    })().catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [notice, token, pathname, refreshNotifications]);
  const close = () => router.replace(result?.notice.destino === "chat" ? "/messages" : result?.notice.destino === "reclamo" ? "/wallet" : "/jobs");
  if (pathname !== "/activity") return null;
  if (!user) return <SignInPrompt />;
  if (result?.notice.reclamo_id) return <Page><ClaimDetail id={result.notice.reclamo_id} done={close}/></Page>;
  if (result?.job) return result.notice.destino === "chat" ? <Chat key={notice} job={result.job} close={close}/> : <OfferDetail key={notice} job={result.job} close={close}/>;
  return <Page><Button secondary title="Volver" onPress={close}/><Copy>{error || (result ? result.notice.mensaje : "Abriendo notificación…")}</Copy></Page>;
}
