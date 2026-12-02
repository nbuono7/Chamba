import { formatDate } from "../dates";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { api } from "../api";
import { useApp } from "../state";
import { Copy, Title, Button } from "../ui";
import { Back } from "./Back";
type Notice = {
  id: string;
  destino?: string | null;
  titulo: string;
  mensaje: string;
  created_at: string;
  leida_at?: string;
};
export function Notifications({ inbox = false }: { inbox?: boolean }) {
  const { user, token, colors, notificationRevision, refreshNotifications, notificationOpen: open, setNotificationOpen: setOpen } = useApp();
  const [rows, setRows] = useState<Notice[]>([]);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = () =>
      api<Notice[]>("/api/notificaciones", token)
        .then((r) => {
          if (active) {
            setRows(r);
            setError("");
          }
        })
        .catch(() => {
          if (active) setError("No pudimos cargar las notificaciones.");
        });
    void load();
    const timer = setInterval(load, 45000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, token, open, revision, notificationRevision]);
  if (!user) return null;
  return (
    <>
      {!inbox && <Pressable
        accessibilityRole="button"
        accessibilityLabel="Notificaciones"
        onPress={() => setOpen(true)}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 4, flexShrink: 0 }}
      >
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none"><Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        {rows.some((n) => !n.leida_at) && (
          <View
            style={{
              position: "absolute",
              right: 12,
              top: 12,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: colors.accent,
            }}
          />
        )}
      </Pressable>}
      {inbox && <Modal
        visible={open}
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
            <Back onPress={() => setOpen(false)} />
            <Title>Notificaciones</Title>
            <Button
              secondary
              title="Actualizar"
              onPress={() => setRevision((v) => v + 1)}
            />
            {!!error && <Copy>{error}</Copy>}
            {!rows.length && !error && (
              <Copy muted>No tenés notificaciones todavía.</Copy>
            )}
            {rows.map((n) => (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                accessibilityLabel={`${n.titulo}. ${n.leida_at ? "Leída" : "Marcar como leída"}`}
                onPress={() => {
                  void api("/api/notificaciones/" + n.id + "/leida", token, {})
                    .then(() => {
                      setRows(r => r.map(x => x.id === n.id ? {...x, leida_at:new Date().toISOString()} : x));
                      refreshNotifications();
                      if (n.destino) { setOpen(false); router.push({pathname:"/activity", params:{notice:n.id}}); }
                    })
                    .catch(() =>
                      setError("No pudimos marcar la notificación."),
                    );
                }}
                style={{
                  padding: 16,
                  gap: 8,
                  borderRadius: 10,
                  backgroundColor: n.leida_at ? colors.surface : colors.tint,
                }}
              >
                <Copy size={18}>{n.titulo}</Copy>
                <Copy>{n.mensaje}</Copy>
                <Copy muted size={12}>
                  {formatDate(n.created_at, 'datetime')}
                </Copy>
              </Pressable>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>}
    </>
  );
}
