import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useColorScheme } from "react-native";
import { api, ApiError } from "./api";
import { storage } from "./storage";
import { User, Mode, canProvide } from "./domain";
import { Appearance } from "./theme";
import { useThemeTransition } from "./useThemeTransition";
function useAppState() {
  const system = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>("light");
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string>();
  const [mode, setModeState] = useState<Mode>("cliente");
  const [jobsRevision, setJobsRevision] = useState(0);
  const refreshJobs = () => setJobsRevision((value) => value + 1);
  const [restoreRevision, setRestoreRevision] = useState(0);
  const [restoreBlocked, setRestoreBlocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const refreshNotifications = useCallback(() => setNotificationRevision(v => v + 1), []);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const openNotifications = useCallback(() => setNotificationOpen(true), []);
  const [menu, setMenu] = useState(false);
  const [register, setRegister] = useState<false | "create" | "verify">(false);
  const [login, setLogin] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const dark =
    appearance === "dark" || (appearance === "system" && system === "dark");
  const theme = useThemeTransition(dark, ready);
  async function signOut(revoke = true) {
    if (revoke && token) {
      try { await api('/api/usuarios/logout', token, {}); }
      catch (e) { if (!(e instanceof ApiError) || e.status !== 401) throw e; }
    }
    setNotificationOpen(false);
    setUser(null);
    setToken(undefined);
    setModeState("cliente");
    await storage.remove("session");
  }
  async function acceptSession(nextToken: string, nextUser: User) {
    if (nextUser.tipo === "admin")
      throw Error("La administración se gestiona desde la web.");
    if (!["aprobado", "pendiente"].includes(nextUser.estado))
      throw Error(
        "Tu cuenta tiene acceso limitado. Gestioná su estado desde la web.",
      );
    await storage.set("session", nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setModeState(canProvide(nextUser) ? "profesional" : "cliente");
    setLogin(false);
    setSessionError("");
  }
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const preference = await storage.get("appearance");
        if (alive && ["system", "light", "dark"].includes(preference || ""))
          setAppearanceState(preference as Appearance);
        const saved = await storage.get("session");
        if (saved) {
          const rows = await api<User[]>("/api/usuarios", saved);
          if (alive && rows[0]) {
            let activeToken = saved;
            try {
              const upgraded = await api<{token:string}>('/api/usuarios/sesion', saved, {});
              activeToken = upgraded.token;
            } catch (e) { if (e instanceof ApiError && e.status === 401) throw e; }
            if (alive) await acceptSession(activeToken, rows[0]);
          }
        }
      } catch (e) {
        if (alive) setRestoreBlocked(!(e instanceof ApiError && e.status === 401));
        if (e instanceof ApiError && e.status === 401)
          await storage.remove("session");
        if (alive) setSessionError(e instanceof ApiError && e.status === 401 ? "Iniciá sesión para continuar." : "No pudimos recuperar tu sesión. Revisá la conexión y volvé a intentar.");
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [restoreRevision]);
  async function request<T>(
    path: string,
    body?: unknown,
    method?: "GET" | "POST" | "PATCH" | "DELETE",
  ) {
    try {
      return await api<T>(path, token, body, 30000, method);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await signOut(false);
        setSessionError("Tu sesión cambió. Volvé a ingresar.");
        setLogin(true);
      }
      throw e;
    }
  }
  async function setAppearance(value: Appearance) {
    setAppearanceState(value);
    await storage.set("appearance", value);
  }
  function setMode(value: Mode) {
    setModeState(
      value === "profesional" && !canProvide(user) ? "cliente" : value,
    );
    setMenu(false);
  }
  return {
    notificationOpen, setNotificationOpen, openNotifications, notificationRevision, refreshNotifications,
    jobsRevision,
    refreshJobs,
    user,
    token,
    mode,
    setMode,
    ready,
    restoreBlocked,
    retrySession: () => { setRestoreBlocked(false); setReady(false); setRestoreRevision(value => value + 1); },
    colors: theme.colors,
    dark: theme.dark,
    appearance,
    setAppearance,
    menu,
    setMenu,
    register,
    setRegister,
    login,
    setLogin,
    acceptSession,
    signOut,
    request,
    sessionError,
  };
}
type State = ReturnType<typeof useAppState>;
const Context = createContext<State | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const value = useAppState();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useApp() {
  return useContext(Context)!;
}
