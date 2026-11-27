import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "../state";
import { api } from "../api";
import { Button, Copy, Title, openWeb } from "../ui";
import { Field } from "../registration/fields";
import { canProvide, money, type Job } from "../domain";
import {
  feeQuote,
  offerActions,
  parsePrice,
  type Offer,
  type FeeConfig,
} from "./model";
export function OfferDetail({ job, close }: { job: Job; close: () => void }) {
  const app = useApp(),
    { colors, user, token } = app;
  const [snapshot, setSnapshot] = useState<{
    job?: Job;
    offers: Offer[];
    config: FeeConfig;
  }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [confirm, setConfirm] = useState<{
    path: string;
    body: unknown;
    price: number;
    label: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Job[]>("/api/pedidos", token),
      api<Offer[]>(
        "/api/ofertas?pedido_id=" + encodeURIComponent(job.id),
        token,
      ),
      api<FeeConfig>("/api/config"),
    ])
      .then(([jobs, offers, config]) => {
        if (
          !Number.isFinite(config.comision_pct) ||
          !Number.isFinite(config.piso_comision) ||
          !Number.isFinite(config.precio_minimo)
        )
          throw Error("No pudimos verificar la comisión.");
        if (active) {
          setSnapshot({
            job: jobs.find((j) => j.id === job.id),
            offers,
            config,
          });
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [job.id, token, revision]);
  function refresh() {
    setSnapshot(undefined);
    setConfirm(null);
    setEditing(null);
    setPrice("");
    setError("");
    setRevision((v) => v + 1);
  }
  async function send() {
    if (!confirm || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await app.request(confirm.path, confirm.body);
      setNotice("Propuesta actualizada.");
      app.refreshJobs();
      refresh();
    } catch (e) {
      setError(
        (e as Error).message +
          " Actualizá las ofertas antes de intentar otra vez.",
      );
      setConfirm(null);
      setEditing(null);
      setSnapshot(undefined);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function propose(offer?: Offer) {
    try {
      const amount = parsePrice(price, snapshot!.config);
      setConfirm({
        path: offer ? `/api/ofertas/${offer.id}/contraoferta` : "/api/ofertas",
        body: offer
          ? { nuevo_precio: amount }
          : { pedido_id: job.id, precio_ofertado: amount },
        price: amount,
        label: offer ? "Enviar contraoferta" : "Enviar cotización",
      });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const current = snapshot?.job;
  const customer = current?.usuario_id === user?.id;
  const provider = !!user && canProvide(user) && !customer;
  const visible =
    snapshot?.offers.filter((o) => customer || o.socio_id === user?.id) || [];
  const canNew =
    provider &&
    current?.estado === "nuevo" &&
    !visible.some((o) =>
      ["pendiente", "negociando", "aceptada"].includes(o.estado),
    );
  let preview: ReturnType<typeof feeQuote> | undefined;
  if (snapshot && editing) {
    try {
      preview = feeQuote(parsePrice(price, snapshot.config), snapshot.config);
    } catch {}
  }
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!busy) close();
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 24, gap: 16 }}
          >
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={close}
              style={{ alignSelf: "flex-end", padding: 12 }}
            >
              <Copy>Cerrar</Copy>
            </Pressable>
            <Title>{job.servicio}</Title>
            <Copy>{job.descripcion}</Copy>
            {job.zona && <Copy muted>{job.zona}</Copy>}
            {!snapshot && !error && <ActivityIndicator color={colors.accent} />}
            {!!notice && <Copy>{notice}</Copy>}
            {!!error && (
              <View accessibilityRole="alert">
                <Copy>{error}</Copy>
              </View>
            )}
            <Button
              secondary
              title="Actualizar ofertas"
              disabled={busy}
              onPress={refresh}
            />
            {snapshot && !current && (
              <Copy>
                El trabajo ya no está disponible para negociar desde tu cuenta.
              </Copy>
            )}
            {snapshot && current && (
              <>
                <Copy muted>
                  {current.estado === "nuevo"
                    ? "El precio incluye mano de obra, insumos y traslados si corresponden."
                    : "Este trabajo ya no admite nuevas ofertas."}
                </Copy>
                {visible.length === 0 && !canNew && (
                  <Copy>Todavía no hay ofertas para mostrar.</Copy>
                )}
                {visible.map((offer) => {
                  const actions = user
                    ? offerActions(offer, current, user)
                    : { counter: false, agree: false, checkout: false };
                  return (
                    <View
                      key={offer.id}
                      style={{
                        gap: 12,
                        paddingVertical: 18,
                        borderTopWidth: 1,
                        borderColor: colors.line,
                      }}
                    >
                      <Copy size={21}>
                        {customer
                          ? `${offer.socio_nombre}${offer.es_empresa ? " · Empresa" : ""}`
                          : "Tu propuesta"}
                      </Copy>
                      <Copy size={24}>
                        {money(Number(offer.precio_ofertado))}
                      </Copy>
                      <Copy muted>
                        {offer.estado} · Última propuesta:{" "}
                        {offer.ultima_oferta_de === "cliente"
                          ? "Cliente"
                          : "Socio/Empresa"}
                      </Copy>
                      {customer ? (
                        <Copy muted>
                          Calificación:{" "}
                          {offer.rep_promedio || "Sin calificaciones"} ·{" "}
                          {offer.trabajos_completados || 0} trabajos
                        </Copy>
                      ) : (
                        <Copy muted>
                          Neto: {money(Number(offer.precio_neto))} · Comisión:{" "}
                          {money(Number(offer.comision))}
                        </Copy>
                      )}
                      {!confirm && editing !== offer.id && (
                        <>
                          {actions.counter && (
                            <Button
                              secondary
                              disabled={busy}
                              title="Proponer otro precio"
                              onPress={() => {
                                setEditing(offer.id);
                                setPrice("");
                                setError("");
                              }}
                            />
                          )}
                          {actions.agree && (
                            <Button
                              disabled={busy}
                              title="Acordar este precio"
                              onPress={() =>
                                setConfirm({
                                  path: `/api/ofertas/${offer.id}/acordar`,
                                  body: {},
                                  price: Number(offer.precio_ofertado),
                                  label: "Confirmar acuerdo de precio",
                                })
                              }
                            />
                          )}{" "}
                          {actions.checkout && (
                            <Button
                              disabled={busy}
                              title="Confirmar contratación en la web"
                              onPress={() =>
                                openWeb(
                                  user?.tipo === "socio"
                                    ? "/panel-socio"
                                    : "/panel-cliente",
                                )
                              }
                            />
                          )}
                        </>
                      )}
                    </View>
                  );
                })}
                {canNew && !editing && !confirm && (
                  <Button
                    title="Cotizar este trabajo"
                    onPress={() => {
                      setEditing("new");
                      setPrice("");
                    }}
                  />
                )}
                {editing && !confirm && (
                  <>
                    <Field
                      label="Precio del trabajo en pesos (sin centavos)"
                      value={price}
                      onChangeText={setPrice}
                      editable={!busy}
                      keyboardType="number-pad"
                      placeholder="Ej.: 15000"
                      maxLength={15}
                    />
                    {preview && provider && (
                      <Copy muted>
                        Neto estimado: {money(preview.neto)} · Comisión:{" "}
                        {money(preview.comision)}
                      </Copy>
                    )}
                    <Button
                      title="Revisar propuesta"
                      disabled={busy}
                      onPress={() =>
                        propose(visible.find((o) => o.id === editing))
                      }
                    />
                    <Button
                      secondary
                      title="Cancelar edición"
                      disabled={busy}
                      onPress={() => setEditing(null)}
                    />
                  </>
                )}
                {confirm && (
                  <View
                    style={{
                      gap: 14,
                      padding: 16,
                      backgroundColor: colors.tint,
                      borderRadius: 12,
                    }}
                  >
                    <Copy size={21}>{confirm.label}</Copy>
                    <Copy size={24}>{money(confirm.price)}</Copy>
                    {provider && (
                      <Copy>
                        El Cliente deberá confirmar la contratación para
                        habilitar el chat.
                      </Copy>
                    )}
                    <Button
                      disabled={busy}
                      title={busy ? "Enviando…" : "Confirmar"}
                      onPress={() => void send()}
                    />
                    <Button
                      secondary
                      disabled={busy}
                      title="Volver"
                      onPress={() => setConfirm(null)}
                    />
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
