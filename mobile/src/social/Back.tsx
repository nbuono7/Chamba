import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../state";
import { accountLabel, canProvide } from "../domain";
import { Button, Copy, openWeb } from "../ui";
export function Back({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  const app = useApp();
  const { colors } = app;
  const [menu, setMenu] = useState(false);
  return <View style={{ alignSelf: "stretch", gap: 4 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={menu ? "Cerrar menú" : "Abrir menú"} accessibilityState={{ expanded: menu }} disabled={disabled} onPress={() => setMenu(v => !v)} style={{ alignSelf: "flex-start", padding: 12 }}>
      <Ionicons name="menu-outline" size={26} color={colors.text} />
    </Pressable>
    {menu && <View style={{ padding: 16, gap: 14, backgroundColor: colors.surface, borderRadius: 12 }}>
      <Copy>{app.user ? accountLabel(app.user) : "Tu Chamba"}</Copy>
      {canProvide(app.user) && <Button title={app.mode === "cliente" ? `Cambiar a modo ${accountLabel(app.user)}` : "Cambiar a modo Cliente"} onPress={() => { app.setMode(app.mode === "cliente" ? "profesional" : "cliente"); setMenu(false); }} />}
      {app.user?.estado === "pendiente" && <Copy>Tu perfil profesional está en revisión. Ya podés pedir servicios como Cliente.</Copy>}
      <Button secondary title="Ayuda" onPress={() => { setMenu(false); void openWeb("/reclamos"); }} />
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" disabled={disabled} onPress={onPress} style={{ alignSelf: "flex-start", padding: 12, opacity: disabled ? 0.5 : 1 }}>
      <Ionicons name="chevron-back" size={28} color={colors.text} />
    </Pressable>
  </View>;
}
