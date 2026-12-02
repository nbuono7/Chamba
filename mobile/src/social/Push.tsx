import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import type { NotificationResponse } from "expo-notifications";
import { useApp } from "../state";
import { api } from "../api";
import { storage } from "../storage";
import { Button, Copy } from "../ui";
import { Folder } from "./Folder";
const available = Platform.OS !== "web" && Constants.appOwnership !== "expo" && Device.isDevice;
const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId || process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
let deviceOperation: Promise<unknown> = Promise.resolve();
function serial<T>(operation: () => Promise<T>): Promise<T> {
  const next = deviceOperation.then(operation, operation);
  deviceOperation = next.catch(() => {});
  return next;
}
async function register(token: string, ask: boolean, current: () => boolean | Promise<boolean> = () => true) {
  const N = await import("expo-notifications");
  if (Platform.OS === "android") await N.setNotificationChannelAsync("chamba", { name: "ChamBA", importance: N.AndroidImportance.DEFAULT });
  let permission = await N.getPermissionsAsync();
  if (!permission.granted && ask) permission = await N.requestPermissionsAsync();
  if (!permission.granted) throw Error("Activá las notificaciones de ChamBA en los ajustes del celular.");
  const deviceToken = (await N.getExpoPushTokenAsync({ projectId })).data;
  if (!await current()) return;
  await api("/api/notificaciones/dispositivo", token, { token: deviceToken, plataforma: Platform.OS, activo: true });
  if (await current()) await storage.set("push-device-token", deviceToken);
}
export function PushSettings() {
  const { user, token } = useApp();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!user || !token) return null;
  async function change(enabled: boolean) {
    if (busy || !user || !token) return;
    setBusy(true); setMessage("");
    try {
      // Save the opt-out first so returning from settings cannot re-enable it.
      if (!enabled) await storage.set("push-enabled-" + user.id, "no");
      if (enabled) await serial(() => register(token, true));
      else {
        const saved = await storage.get("push-device-token");
        if (saved) await serial(() => api("/api/notificaciones/dispositivo", token, { token: saved, plataforma: Platform.OS, activo: false }));
      }
      await storage.set("push-enabled-" + user.id, enabled ? "yes" : "no");
      setMessage(enabled ? "Notificaciones activadas en este celular." : "Notificaciones desactivadas en este celular.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "No pudimos guardar el cambio. Volvé a intentar."); }
    finally { setBusy(false); }
  }
  return <Folder title="Notificaciones del celular" icon="notifications-outline">
    {!available ? <Copy>Disponibles en la versión instalada de ChamBA. En esta vista podés consultar la campana dentro de la app.</Copy> : !projectId ? <Copy>Las notificaciones estarán disponibles cuando se complete la configuración de esta versión.</Copy> : <>
      <Copy muted>Recibí avisos aunque no estés usando la app.</Copy>
      <Button title={busy ? "Guardando…" : "Activar notificaciones"} disabled={busy} onPress={() => void change(true)} />
      <Button secondary title="Desactivar en este celular" disabled={busy} onPress={() => void change(false)} />
      <Button secondary title="Abrir ajustes del celular" onPress={() => void Linking.openSettings().catch(() => setMessage("Abrí los ajustes del celular y buscá ChamBA."))} />
    </>}
    {!!message && <Copy>{message}</Copy>}
  </Folder>;
}
export function PushReceiver() {
  const { user, token, openNotifications } = useApp();
  const userId = user?.id;
  useEffect(() => {
    if (!available || !projectId || !userId || !token) return;
    let active = true;
    let module: typeof import("expo-notifications") | undefined;
    const subscriptions: { remove(): void }[] = [];
    const restore = async () => {
      try {
        if (active && await storage.get("push-enabled-" + userId) === "yes")
          await serial(() => register(token, false, async () => active && await storage.get("push-enabled-" + userId) === "yes"));
      } catch { /* Keep the inbox usable offline; retry on next foreground. */ }
    };
    void (async () => {
      const N = await import("expo-notifications");
      if (!active) return;
      module = N;
      N.setNotificationHandler({ handleNotification: async n => ({ shouldShowBanner: active && n.request.content.data?.usuario_id === userId, shouldShowList: active && n.request.content.data?.usuario_id === userId, shouldPlaySound: false, shouldSetBadge: false }) });
      const handle = (response: NotificationResponse) => {
        if (active && response.notification.request.content.data?.usuario_id === userId) {
          const id = response.notification.request.content.data?.notificacion_id;
          if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) router.push({pathname:"/activity", params:{notice:id}});
          else openNotifications();
        }
        N.clearLastNotificationResponse();
      };
      subscriptions.push(N.addNotificationResponseReceivedListener(handle), N.addPushTokenListener(() => void restore()));
      const last = N.getLastNotificationResponse();
      if (last) handle(last);
      await restore();
    })().catch(() => {});
    const appState = AppState.addEventListener("change", state => { if (state === "active") void restore(); });
    return () => { active = false; appState.remove(); subscriptions.forEach(s => s.remove()); module?.setNotificationHandler(null); };
  }, [userId, token, openNotifications]);
  return null;
}
