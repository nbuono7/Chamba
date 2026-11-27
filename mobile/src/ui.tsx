import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Linking,
} from "react-native";
import { useApp } from "./state";
export function Copy({
  children,
  muted = false,
  size = 16,
}: {
  children: React.ReactNode;
  muted?: boolean;
  size?: number;
}) {
  const { colors } = useApp();
  return (
    <Text
      style={{
        color: muted ? colors.muted : colors.text,
        fontSize: size,
        lineHeight: size * 1.45,
      }}
    >
      {children}
    </Text>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: secondary ? colors.surface : colors.accent,
        padding: 16,
        borderRadius: 12,
        alignItems: "center",
        opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        minHeight: 50,
      })}
    >
      <Text
        style={{
          fontSize: 16,
          fontWeight: "600",
          color: secondary ? colors.text : "#fff",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Page({ children }: { children: React.ReactNode }) {
  const { colors } = useApp();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
export function Title({ children }: { children: React.ReactNode }) {
  const { colors } = useApp();
  return (
    <Text
      accessibilityRole="header"
      style={{
        fontSize: 30,
        fontWeight: "700",
        letterSpacing: -1,
        color: colors.text,
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );
}
export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ paddingVertical: 35, gap: 10 }}>
      <Copy size={21}>{title}</Copy>
      <Copy muted>{body}</Copy>
    </View>
  );
}
export function SignInPrompt() {
  const { setLogin } = useApp();
  return (
    <Page>
      <Empty
        title="Todo en tu cuenta"
        body="Ingresá con el mismo usuario que usás en Chamba."
      />
      <Button title="Iniciar sesión" onPress={() => setLogin(true)} />
    </Page>
  );
}
export const openWeb = (path: string) =>
  Linking.openURL("https://chamba-vert.vercel.app" + path);
export const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 40, gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  field: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    minHeight: 52,
  },
});
