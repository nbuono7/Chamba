import { AccountActivity } from "./social/AccountActivity";
import React, { useEffect, useEffectEvent, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Conversations } from "./social/Chat";
import { Benefits } from "./social/Benefits";
import { EmailSettings } from "./social/EmailSettings";
import { PushSettings } from "./social/Push";
import { Folder } from "./social/Folder";
import { ProfileInfo } from "./social/ProfileInfo";
import { OfferDetail } from "./offers/OfferDetail";
import type { Offer } from "./offers/model";
import { NewRequest } from "./requests/NewRequest";
import { House } from "./House";
import { SvgXml } from "react-native-svg";
import { useApp } from "./state";
import { brand } from "./brand";
import { Job, ownJobs, money, reviewNotice, accountLabel } from "./domain";
import {
  Page,
  Copy,
  Button,
  Title,
  Empty,
  SignInPrompt,
  openWeb,
  styles,
} from "./ui";
export function useRemote<T>(path: string, enabled = true) {
  const app = useApp();
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error: string;
  }>();
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([path, app.token, revision, app.jobsRevision]);
  const request = useEffectEvent(() => app.request<T>(path));
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    request()
      .then((data) => {
        if (active) setResult({ key, data, error: "" });
      })
      .catch((e) => {
        if (active) setResult({ key, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [key, enabled]);
  const current = enabled && result?.key === key ? result : undefined;
  return {
    data: current?.data,
    error: current?.error || "",
    loading: enabled && !current,
    reload: () => setRevision((v) => v + 1),
  };
}

function ErrorBox({ text, retry }: { text: string; retry: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Copy>{text}</Copy>
      <Button title="Volver a intentar" secondary onPress={retry} />
    </View>
  );
}
const iconKeys: Record<string, keyof typeof brand> = {
  Plomería: "icono-plomeria-color",
  Electricidad: "icono-electricidad-color",
  Gas: "icono-gas-color",
  Cerrajería: "icono-cerrajeria-color",
  Fletes: "icono-fletes-color",
  Limpieza: "icono-limpieza-color",
  Pintura: "icono-pintura-color",
  Albañilería: "icono-albanileria-color",
  Jardinero: "icono-jardineria-color",
  Jardinería: "icono-jardineria-color",
};
export function Home() {
  const { user, mode, colors, setLogin } = useApp();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [service, setService] = useState<string>();
  const catalog = useRemote<{ nombre: string; activa: boolean }[]>(
    "/api/especialidades",
  );
  const opportunities = useRemote<Job[]>(
    "/api/pedidos?estado=nuevo",
    mode === "profesional" && !!user,
  );
  const notice = reviewNotice(user);
  if (mode === "profesional")
    return (
      <Page>
        <Copy muted>
          {accountLabel(user)} · {user?.especialidad || "Tus servicios"}
        </Copy>
        <Title>Hay Changas por hacer.</Title>
        <Copy muted>Oportunidades de tus especialidades y zona.</Copy>
        {opportunities.loading && (
          <ActivityIndicator color={colors.accent} />
        )}{" "}
        {opportunities.error && (
          <ErrorBox text={opportunities.error} retry={opportunities.reload} />
        )}{" "}
        {opportunities.data
          ?.filter((j) => j.usuario_id !== user?.id)
          .map((j) => (
            <JobRow key={j.id} job={j} />
          ))}
        {opportunities.data &&
          !opportunities.data.some((j) => j.usuario_id !== user?.id) && (
            <Empty
              title="Por ahora, todo al día"
              body="Las nuevas oportunidades van a aparecer acá."
            />
          )}
      </Page>
    );
  return (
    <Page>
      <Copy muted>
        {user
          ? `Hola, ${user.nombre.split(" ")[0]}`
          : "Tu casa, en buenas manos"}
      </Copy>
      <Title>¿Qué necesitás resolver?</Title>
      {notice && (
        <View
          style={{
            backgroundColor: colors.tint,
            borderLeftWidth: 3,
            borderLeftColor: colors.accent,
            padding: 14,
            borderRadius: 4,
          }}
        >
          <Copy size={14}>{notice}</Copy>
        </View>
      )}
      <TextInput
        accessibilityLabel="Buscar un servicio"
        placeholder="Buscá un oficio"
        placeholderTextColor={colors.muted}
        value={search}
        onChangeText={setSearch}
        style={[
          styles.field,
          {
            borderColor: colors.line,
            color: colors.text,
            backgroundColor: colors.surface,
          },
        ]}
      />
      {!search && (
        <View
          style={{
            backgroundColor: "#F7F5F1",
            borderRadius: 16,
            paddingVertical: 8,
          }}
        >
          <House specialty={service} />
        </View>
      )}
      {catalog.loading && <ActivityIndicator color={colors.accent} />}{" "}
      {catalog.error && (
        <ErrorBox text={catalog.error} retry={catalog.reload} />
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {catalog.data
          ?.filter(
            (s) =>
              s.activa &&
              s.nombre
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .includes(
                  search
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .toLowerCase(),
                ),
          )
          .map((s) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: service === s.nombre }}
              key={s.nombre}
              onPress={() => setService(s.nombre)}
              style={{
                width: "30%",
                flexGrow: 1,
                borderWidth: 1,
                borderColor: service === s.nombre ? colors.accent : colors.line,
                borderRadius: 12,
                padding: 14,
                alignItems: "center",
                gap: 10,
                backgroundColor:
                  service === s.nombre ? colors.tint : colors.background,
              }}
            >
              {iconKeys[s.nombre] && (
                <SvgXml
                  xml={brand[iconKeys[s.nombre]]}
                  width={37}
                  height={33}
                />
              )}
              <Text
                style={{
                  color: colors.text,
                  fontSize: 13,
                  fontWeight: "600",
                  textAlign: "center",
                }}
              >
                {s.nombre === "Jardinero" ? "Jardinería" : s.nombre}
              </Text>
            </Pressable>
          ))}
      </View>
      {creating && service && user && (
        <NewRequest service={service} close={() => setCreating(false)} />
      )}
      {service && (
        <View style={{ gap: 12, paddingTop: 8 }}>
          <Copy size={21}>{service}</Copy>
          <Button
            title={user ? "Pedir este servicio" : "Ingresar para continuar"}
            onPress={() => (user ? setCreating(true) : setLogin(true))}
          />
        </View>
      )}
    </Page>
  );
}
function JobRow({ job }: { job: Job }) {
  const [detail, setDetail] = useState(false);
  const { colors, dark } = useApp();
  return (
    <View
      style={{
        paddingVertical: 18,
        backgroundColor: job.es_favorito
          ? dark
            ? "#30291C"
            : "#FFFAEE"
          : colors.background,
        borderWidth: job.es_favorito ? 1 : 0,
        borderRadius: job.es_favorito ? 20 : 0,
        marginVertical: job.es_favorito ? 6 : 0,
        borderLeftColor: "#B88A22",
        paddingHorizontal: job.es_favorito ? 18 : 0,
        borderBottomWidth: 1,
        borderColor: job.es_favorito ? (dark ? "#675333" : "#EBD9AA") : colors.line,
        gap: 12,
      }}
    >
      {detail && <OfferDetail job={job} close={() => setDetail(false)} />}
      <View style={styles.row}>
        <Copy size={19}>{job.servicio}</Copy>
        <Text style={{ fontSize: 13, color: colors.accent }}>
          {job.estado.replace("_", " ")}
        </Text>
      </View>
      {job.es_favorito && <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Text style={{ color: dark ? "#EAC678" : "#967018", fontSize: 18 }}>★</Text><Copy size={13}>Sos uno de sus favoritos</Copy></View>}
      {job.urgencia === "Alta" && (
        <Copy>Urgencia alta: podés cobrar un poco más.</Copy>
      )}
      <Copy muted>{job.descripcion || "Sin descripción"}</Copy>
      <Button secondary title={job.estado === "nuevo" ? "Ver ofertas" : "Ver Changa"} onPress={() => setDetail(true)} />
      {job.zona && (
        <Copy muted size={14}>
          {job.zona}
        </Copy>
      )}
    </View>
  );
}
export function Jobs() {
  const { user, mode, colors } = useApp();
  const r = useRemote<Job[]>("/api/pedidos", !!user);
  const offers = useRemote<Offer[]>(
    "/api/ofertas",
    !!user && mode === "profesional",
  );
  if (!user) return <SignInPrompt />;
  const rows = ownJobs(r.data || [], user, mode);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={rows}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={r.loading}
            onRefresh={r.reload}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <>
            <Title>Mis Changas</Title>
            <Copy muted>
              {mode === "cliente"
                ? "Lo que pediste para tu casa."
                : "Tus Changas asignadas."}
            </Copy>
            {r.error && <ErrorBox text={r.error} retry={r.reload} />}
            {mode === "profesional" && (
              <View style={{ gap: 12, paddingVertical: 18 }}>
                <Copy size={22}>Mis ofertas</Copy>
                {offers.loading && <ActivityIndicator color={colors.accent} />}
                {offers.error && (
                  <ErrorBox text={offers.error} retry={offers.reload} />
                )}
                {[
                  ...new Set(
                    (offers.data || [])
                      .filter(
                        (o) =>
                          o.socio_id === user.id &&
                          ["pendiente", "negociando"].includes(o.estado),
                      )
                      .map((o) => o.pedido_id),
                  ),
                ].map((id) => (
                  <JobRow
                    key={id}
                    job={
                      (r.data || []).find((j) => j.id === id) || {
                        id,
                        usuario_id: "",
                        servicio: "Propuesta enviada",
                        descripcion: "",
                        estado: "",
                      }
                    }
                  />
                ))}
                <Copy size={22}>Changas asignadas</Copy>
              </View>
            )}
          </>
        }
        renderItem={({ item }) => <JobRow job={item} />}
        ListEmptyComponent={
          !r.loading && !r.error ? (
            <Empty
              title="Tu próxima Changa empieza acá"
              body={
                mode === "cliente"
                  ? "Elegí un oficio desde Inicio para pedir un servicio."
                  : "Cuando aceptes una Changa la vas a encontrar acá."
              }
            />
          ) : undefined
        }
      />
    </View>
  );
}
export function Messages() {
  return <Conversations />;
}
export function Wallet() {
  const { user, colors } = useApp();
  const r = useRemote<{ saldo_disponible: number; saldo_bloqueado: number }>(
    "/api/custodia/me",
    !!user,
  );
  if (!user) return <SignInPrompt />;
  return (
    <Page>
      <Title>Billetera</Title>
      <Copy muted>Pagos simulados · No se mueve dinero real</Copy>
      {r.loading && <ActivityIndicator color={colors.accent} />}{" "}
      {r.error && <ErrorBox text={r.error} retry={r.reload} />}{" "}
      {r.data && (
        <>
          <View
            style={{
              backgroundColor: colors.surface,
              padding: 24,
              borderRadius: 18,
              gap: 8,
              marginTop: 12,
            }}
          >
            <Copy muted>Saldo disponible</Copy>
            <Text
              style={{ fontSize: 38, fontWeight: "600", color: colors.text }}
            >
              {money(Number(r.data.saldo_disponible || 0))}
            </Text>
          </View>
          <View style={{ padding: 20, gap: 6 }}>
            <Copy muted>Saldo bloqueado</Copy>
            <Copy size={25}>{money(Number(r.data.saldo_bloqueado || 0))}</Copy>
          </View>
          <AccountActivity onBalanceChange={r.reload} />
        </>
      )}
    </Page>
  );
}
export function Profile() {
  const { setRegister } = useApp();
  const { user, colors, appearance, setAppearance, setLogin, signOut } =
    useApp();
  return (
    <Page>
      <Title>{user?.nombre || "Tu perfil"}</Title>
      {user ? (
        <>
          <Copy muted>{accountLabel(user)}</Copy>
          <ProfileInfo />
          <Benefits key={user.id} />
          <Copy>
            {user.estado === "pendiente"
              ? "Perfil profesional en revisión"
              : "Cuenta activa"}
          </Copy>
        </>
      ) : (
        <Button title="Iniciar sesión" onPress={() => setLogin(true)} />
      )}
      <View
        style={{ height: 1, backgroundColor: colors.line, marginVertical: 12 }}
      />
      <PushSettings />
      <EmailSettings />
      <Folder title="Apariencia" icon="contrast-outline">
      {(
        [
          ["light", "Claro"],
          ["dark", "Oscuro"],
          ["system", "Según el dispositivo"],
        ] as const
      ).map(([value, label]) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          accessibilityState={{ checked: appearance === value }}
          onPress={() => setAppearance(value)}
          style={[
            styles.row,
            {
              paddingVertical: 16,
              borderBottomWidth: 1,
              borderColor: colors.line,
            },
          ]}
        >
          <Copy>{label}</Copy>
          <Text style={{ color: colors.accent, fontSize: 22 }}>
            {appearance === value ? "●" : "○"}
          </Text>
        </Pressable>
      ))}
      </Folder>
      {!user && (
        <View style={{ gap: 10, marginTop: 15 }}>
          <Copy size={21}>Sumate a Chamba</Copy>
          <Button
            secondary
            title="Crear cuenta"
            onPress={() => setRegister("create")}
          />
        </View>
      )}
      <Button
        secondary
        title="Ayuda y reclamos en la web"
        onPress={() => openWeb("/reclamos")}
      />
      {user && (
        <Button
          secondary
          title="Cerrar sesión"
          onPress={() => void signOut().catch(e => Alert.alert("No pudimos cerrar la sesión", e.message))}
        />
      )}
      <Copy muted size={13}>
        Chamba móvil · Versión de desarrollo 0.1
      </Copy>
    </Page>
  );
}
