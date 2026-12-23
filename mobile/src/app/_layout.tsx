import { Button, Copy } from "../ui";
import React from "react";
import { PushReceiver } from "../social/Push";
import { Notifications } from "../social/Notifications";
import { View, Pressable, ActivityIndicator } from "react-native";
import { Tabs } from "expo-router";

import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import { AppProvider, useApp } from "../state";
import { Overlays } from "../overlays";
import { brand } from "../brand";

const icons: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  index: "home-outline",
  jobs: "briefcase-outline",
  messages: "chatbubble-outline",
  wallet: "wallet-outline",
  profile: "person-outline",
};
function Navigation() {
  const { colors, dark, ready, setMenu, user, restoreBlocked, retrySession } = useApp();
  if (!ready)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  if (restoreBlocked) return <View style={{flex:1,justifyContent:"center",padding:24,gap:16,backgroundColor:colors.background}}><Copy>No pudimos recuperar tu sesión. Revisá tu conexión.</Copy><Button title="Reintentar" onPress={retrySession}/></View>;
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Tabs
        key={user?.id || "guest"}
        screenOptions={({ route }) => ({
          headerTitle: () => (
            <SvgXml
              xml={dark ? brand["logo-blanco"] : brand["logo-negro"]}
              width={124}
              height={24}
            />
          ),
          headerRight: () => <Notifications />,
          headerTitleAlign: "center",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir menú"
              onPress={() => setMenu(true)}
              style={{ padding: 14, marginLeft: 8 }}
            >
              <Ionicons name="menu-outline" size={26} color={colors.text} />
            </Pressable>
          ),
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: {
            backgroundColor: colors.background,
            borderTopColor: colors.line,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarHideOnKeyboard: true,
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name={icons[route.name]}
              color={focused ? colors.accent : colors.muted}
              size={size}
            />
          ),
          lazy: true,
        })}
      >
        <Tabs.Screen name="assistant" options={{ href: null, title: "Consultá a ChamBA" }} />
        <Tabs.Screen name="activity" options={{ href: null }} />
        <Tabs.Screen name="index" options={{ title: "Inicio" }} />
        <Tabs.Screen name="jobs" options={{ title: "Mis Changas" }} />
        <Tabs.Screen name="messages" options={{ title: "Mensajes" }} />
        <Tabs.Screen name="wallet" options={{ title: "Billetera" }} />
        <Tabs.Screen name="profile" options={{ title: "Perfil" }} />
      </Tabs>
      <Notifications key={user?.id || "guest-inbox"} inbox />
      <PushReceiver />
      <Overlays />
    </>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Navigation />
      </AppProvider>
    </SafeAreaProvider>
  );
}
