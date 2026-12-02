import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { api, ApiError } from "../api";
import { useApp } from "../state";
import { chatOpen, chatReadable, type Job } from "../domain";
import { Copy, Button, Title, Page, SignInPrompt } from "../ui";
import { Field } from "../registration/fields";
import { Back } from "./Back";
type Message = {
  id: string;
  autor_id: string;
  contenido: string;
  created_at: string;
};
type MessagePage = {
  messages: Message[];
  next_before?: string;
  latest?: string;
  reset?: boolean;
  revision: number;
  read_only?: boolean;
  has_more_after?: boolean;
};
export function Conversations() {
  const { user, token, colors } = useApp();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<Job>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = () => {
      if (AppState.currentState !== "active") return;
      void api<Job[]>("/api/conversaciones", token)
        .then((rows) => {
          if (active) {
            setJobs(
              rows.filter(
                (j) =>
                  chatReadable(j) &&
                  [j.usuario_id, j.profesional_id].includes(user.id),
              ),
            );
            setError("");
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    };
    load();
    const timer = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, token, revision]);
  if (!user) return <SignInPrompt />;
  return (
    <Page>
      <Title>Mensajes</Title>
      <Copy muted>
        Los trabajos terminados conservan su conversación en modo lectura.
      </Copy>
      <Button
        secondary
        title="Actualizar"
        onPress={() => setRevision((v) => v + 1)}
      />
      {!!error && <Copy>{error}</Copy>}
      {!jobs.length && !error && <Copy>Todavía no tenés conversaciones.</Copy>}
      {jobs.map((job) => (
        <Pressable
          key={job.id}
          accessibilityRole="button"
          onPress={() => setSelected(job)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            paddingVertical: 18,
            borderBottomWidth: 1,
            borderColor: colors.line,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.tint,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Copy size={22}>{(job.interlocutor_nombre || "U")[0]}</Copy>
          </View>
          <View style={{ flex: 1 }}>
            <Copy size={19}>{job.interlocutor_nombre || "Conversación"}</Copy>
            <Copy muted>{job.servicio}{!chatOpen(job) ? " · Finalizada" : ""}</Copy>
          </View>
        </Pressable>
      ))}
      {selected && (
        <Chat
          job={selected}
          close={() => {
            setSelected(undefined);
            setRevision((v) => v + 1);
          }}
        />
      )}
    </Page>
  );
}
export function Chat({ job, close }: { job: Job; close: () => void }) {
  const app = useApp();
  const { token, user, colors } = app;
  const [rows, setRows] = useState<Message[]>([]);
  const [before, setBefore] = useState<string>();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [readOnly, setReadOnly] = useState(!chatOpen(job));
  const readOnlyRef = useRef(!chatOpen(job));
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [older, setOlder] = useState(false);
  const retry = useRef<{ id: string; text: string } | undefined>(undefined);
  const sending = useRef(false);
  const closedRef = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      running = false,
      latest: string | undefined,
      assignment: number | undefined;
    const load = async () => {
      if (running || closedRef.current || AppState.currentState !== "active")
        return;
      running = true;
      try {
        let more = true;
        while (more && active) {
          const page = await api<MessagePage>(
            "/api/mensajes/" +
              job.id +
              "?page=true" +
              (latest ? "&after=" + encodeURIComponent(latest) : ""),
            token,
          );
          if (!active || closedRef.current) return;
          if (
            page.reset ||
            (assignment !== undefined && assignment !== page.revision)
          ) {
            closedRef.current = true;
            setClosed(true);
            setRows([]);
            return;
          }
          if(page.read_only){readOnlyRef.current=true;setReadOnly(true);}
          assignment = page.revision;
          if (!latest) setBefore(page.next_before);
          setRows((current) =>
            Array.from(
              new Map(
                [...current, ...page.messages].map((m) => [m.id, m]),
              ).values(),
            ).sort(
              (a, b) =>
                a.created_at.localeCompare(b.created_at) ||
                a.id.localeCompare(b.id),
            ),
          );
          latest = page.latest || latest;
          more = !!page.has_more_after;
        }
        setError("");
      } catch (e) {
        if (active) {
          if (e instanceof ApiError && e.status === 403) {
            closedRef.current = true;
            setClosed(true);
            setRows([]);
            clearInterval(timer);
          } else setError((e as Error).message);
        }
      } finally {
        running = false;
      }
    };
    const timer = setInterval(() => void load(), 5000);
    void load();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [job.id, token]);
  const acknowledged = useRef(new Set<string>());
  const { refreshNotifications } = app;
  useEffect(() => {
    if (closed || AppState.currentState !== "active") return;
    let active = true;
    const ids = rows.filter(m => m.autor_id !== user?.id && !acknowledged.current.has(m.id)).map(m => m.id);
    void (async () => {
      for (let i = 0; i < ids.length && active; i += 50) {
        const batch = ids.slice(i, i + 50);
        await api("/api/mensajes/" + job.id + "/leidos", token, { ids: batch });
        batch.forEach(id => acknowledged.current.add(id));
        if (active) refreshNotifications();
      }
    })().catch(() => {});
    return () => { active = false; };
  }, [rows, closed, job.id, token, user?.id, refreshNotifications]);
  async function send() {
    if (sending.current || closed || readOnlyRef.current || !text.trim()) return;
    sending.current = true;
    setBusy(true);
    setError("");
    retry.current ||= { id: randomUUID(), text: text.trim() };
    try {
      const result = await app.request<Message[]>("/api/mensajes", {
        pedido_id: job.id,
        client_message_id: retry.current.id,
        contenido: retry.current.text,
      });
      if (closedRef.current) return;
      setRows((r) =>
        Array.from(
          new Map([...r, ...result].map((m) => [m.id, m])).values(),
        ).sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) ||
            a.id.localeCompare(b.id),
        ),
      );
      retry.current = undefined;
      setText("");
      setFailed(false);
    } catch (e) {
      setFailed(true);
      setError((e as Error).message);
      if (e instanceof ApiError && e.status === 403) {
        closedRef.current = true;
        setClosed(true);
        setRows([]);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={{ paddingHorizontal: 20 }}>
            <Back onPress={close} />
            <Copy size={22}>{job.interlocutor_nombre || "Conversación"}</Copy>
            <Copy muted>{job.servicio}{!chatOpen(job) ? " · Finalizada" : ""}</Copy>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
            {before && !closed && (
              <Button
                secondary
                disabled={older}
                title="Ver mensajes anteriores"
                onPress={() => {
                  setOlder(true);
                  void api<MessagePage>(
                    "/api/mensajes/" +
                      job.id +
                      "?page=true&before=" +
                      encodeURIComponent(before),
                    token,
                  )
                    .then((p) => {
                      if (closedRef.current) return;
                      if (p.reset) {
                        closedRef.current = true;
                        setClosed(true);
                        setRows([]);
                        return;
                      }
                      setBefore(p.next_before);
                      setRows((r) =>
                        Array.from(
                          new Map(
                            [...p.messages, ...r].map((m) => [m.id, m]),
                          ).values(),
                        ),
                      );
                    })
                    .catch((e) => {
                      setError(e.message);
                      if (e instanceof ApiError && e.status === 403) {
                        closedRef.current = true;
                        setClosed(true);
                        setRows([]);
                      }
                    })
                    .finally(() => setOlder(false));
                }}
              />
            )}
            {rows.map((m) => (
              <View
                key={m.id}
                style={{
                  alignSelf:
                    m.autor_id === user?.id ? "flex-end" : "flex-start",
                  maxWidth: "85%",
                  padding: 14,
                  borderRadius: 18,
                  backgroundColor:
                    m.autor_id === user?.id ? colors.tint : colors.surface,
                }}
              >
                <Copy>{m.contenido}</Copy>
                <Copy muted size={11}>
                  {new Date(m.created_at).toLocaleTimeString("es-AR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Copy>
              </View>
            ))}
            {closed && (
              <Copy>
                Esta conversación se cerró permanentemente. Si necesitás ayuda,
                usá Reclamos.
              </Copy>
            )}
            {!!error && <Copy>{error}</Copy>}
          </ScrollView>
          {readOnly && !closed && <View style={{padding:16}}><Copy muted>Trabajo terminado. Podés leer la conversación, pero ya no enviar mensajes.</Copy></View>}
          {!closed && !readOnly && (
            <View style={{ padding: 16, gap: 10 }}>
              <Field
                label="Mensaje"
                value={text}
                onChangeText={setText}
                editable={!busy && !failed}
                maxLength={4000}
                multiline
              />
              <Button
                title={
                  busy ? "Enviando…" : failed ? "Reintentar envío" : "Enviar"
                }
                disabled={busy || !text.trim()}
                onPress={() => void send()}
              />
            </View>
          )}
          {busy && <ActivityIndicator color={colors.accent} />}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
