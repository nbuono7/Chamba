import { Ionicons } from "@expo/vector-icons";
import {
  Registration,
  type RegistrationHandle,
} from "./registration/Registration";
import React, { useRef, useState } from "react";
import {
  Modal,
  View,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "./state";
import { api } from "./api";
import { User, canProvide, accountLabel } from "./domain";
import { Copy, Button, Title, styles, openWeb } from "./ui";
export function Overlays() {
  const app = useApp();
  const { colors } = app;
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const registration = useRef<RegistrationHandle>(null);
  function openRegistration(mode: "create" | "verify") {
    setPassword("");
    setError("");
    app.setRegister(mode);
    app.setLogin(false);
  }
  async function login() {
    setError("");
    setBusy(true);
    try {
      const data = await api<{
        token: string;
        usuario: User;
        requires_mfa?: boolean;
      }>("/api/usuarios/login", undefined, {
        identificador: identifier.trim(),
        password,
      });
      if (data.requires_mfa)
        throw Error("Ingresá al panel de administración desde la web.");
      await app.acceptSession(data.token, data.usuario);
      setPassword("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Modal
        visible={app.menu}
        transparent
        animationType="fade"
        onRequestClose={() => app.setMenu(false)}
      >
        <View
          style={{ flex: 1, flexDirection: "row", backgroundColor: "#0007" }}
        >
          <SafeAreaView
            style={{
              backgroundColor: colors.background,
              width: "85%",
              maxWidth: 360,
              padding: 24,
              gap: 18,
            }}
          >
            <View style={styles.row}>
              <Title>Tu Chamba</Title>
              <Pressable
                accessibilityLabel="Cerrar menú"
                onPress={() => app.setMenu(false)}
                style={{ padding: 12 }}
              >
                <Copy>✕</Copy>
              </Pressable>
            </View>
            <Copy muted>
              {app.user ? accountLabel(app.user) : "Bienvenido"}
            </Copy>
            {canProvide(app.user) ? (
              <Button
                title={
                  app.mode === "cliente"
                    ? `Cambiar a modo ${accountLabel(app.user)}`
                    : "Cambiar a modo Cliente"
                }
                onPress={() =>
                  app.setMode(
                    app.mode === "cliente" ? "profesional" : "cliente",
                  )
                }
              />
            ) : app.user?.estado === "pendiente" ? (
              <Copy>
                Tu perfil profesional está en revisión. Ya podés usar el modo
                Cliente.
              </Copy>
            ) : null}
            <Button
              secondary
              title="Ayuda"
              onPress={() => {
                app.setMenu(false);
                void openWeb("/reclamos");
              }}
            />
            {!app.user && (
              <Button
                title="Ingresar"
                onPress={() => {
                  app.setMenu(false);
                  app.setLogin(true);
                }}
              />
            )}
          </SafeAreaView>
          <Pressable
            accessibilityLabel="Cerrar menú"
            style={{ flex: 1 }}
            onPress={() => app.setMenu(false)}
          />
        </View>
      </Modal>
      <Modal
        visible={app.login || !!app.register}
        animationType="slide"
        onRequestClose={() => {
          if (app.register) {
            registration.current?.close();
            return;
          }
          if (!busy) {
            app.setLogin(false);
            setPassword("");
          }
        }}
      >
        {app.register ? (
          <Registration ref={registration} />
        ) : (
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ padding: 24, gap: 18 }}
              >
                <Pressable
                  accessibilityLabel="Volver"
                  disabled={busy}
                  onPress={() => {
                    app.setLogin(false);
                    setPassword("");
                  }}
                  style={{ alignSelf: "flex-start", padding: 12 }}
                >
                  <Ionicons name="chevron-back" size={28} color={colors.text} />
                </Pressable>
                <Title>Qué bueno verte.</Title>
                <Copy muted>Usá tu cuenta de Chamba.</Copy>
                <Copy>Email o usuario</Copy>
                <TextInput
                  accessibilityLabel="Email o usuario"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  value={identifier}
                  onChangeText={setIdentifier}
                  style={[
                    styles.field,
                    { color: colors.text, borderColor: colors.line },
                  ]}
                />
                <Copy>Contraseña</Copy>
                <TextInput
                  accessibilityLabel="Contraseña"
                  autoCapitalize="none"
                  autoComplete="current-password"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                  onSubmitEditing={() => {
                    if (!busy && identifier && password) void login();
                  }}
                  style={[
                    styles.field,
                    { color: colors.text, borderColor: colors.line },
                  ]}
                />
                {(error || app.sessionError) && (
                  <View accessibilityRole="alert">
                    <Copy>{error || app.sessionError}</Copy>
                  </View>
                )}
                <Button
                  title={busy ? "Ingresando…" : "Ingresar"}
                  disabled={busy || !identifier.trim() || !password}
                  onPress={() => void login()}
                />
                <Button
                  secondary
                  title="Crear cuenta"
                  disabled={busy}
                  onPress={() => openRegistration("create")}
                />
                <Button
                  secondary
                  title="Confirmar mi email"
                  disabled={busy}
                  onPress={() => openRegistration("verify")}
                />
                <Button
                  secondary
                  title="Recuperar acceso en la web"
                  onPress={() => openWeb("/login")}
                />
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        )}
      </Modal>
    </>
  );
}
