import {readAnalysis, type Analysis} from "./analysis";
import {money} from "../domain";
import { pickUpload } from "../registration/files";
import type { Upload } from "../registration/model";
import { Back } from "../social/Back";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useApp } from "../state";
import { api, ApiError } from "../api";
import { Button, Copy, Title } from "../ui";
import { AddressField, Field } from "../registration/fields";
import {
  eligibleFavorites,
  locationPayload,
  requestPayload,
  type Location,
  type Relation,
  type RequestDraft,
} from "./model";
export function NewRequest({
  service,
  close,
}: {
  service: string;
  close: () => void;
}) {
  const app = useApp();
  const { colors, token } = app;
  const [draft, setDraft] = useState<RequestDraft>({
    servicio: service,
    descripcion: "",
    ubicacion_id: "",
    urgencia: "Media",
    socio_preferido_id: "",
  });
  const [analysis, setAnalysis] = useState<{description:string; photos:Upload[]; result:Analysis}>();
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [photos, setPhotos] = useState<Upload[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [favoriteError, setFavoriteError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<"edit" | "review" | "done" | "uncertain">(
    "edit",
  );
  const [chooseFavorite, setChooseFavorite] = useState(false);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [floor, setFloor] = useState("");
  const [reference, setReference] = useState("");
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    let active = true;
    api<Location[]>("/api/ubicaciones", token)
      .then((rows) => {
        if (active) {
          setLocations(rows);
          setLoadError("");
          setDraft((d) => ({
            ...d,
            ubicacion_id: rows.some((r) => r.id === d.ubicacion_id)
              ? d.ubicacion_id
              : rows.find((r) => r.predeterminada)?.id || rows[0]?.id || "",
          }));
        }
      })
      .catch((e) => {
        if (active) setLoadError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    api<Relation[]>("/api/relaciones-socio", token)
      .then((rows) => {
        if (active) {
          setRelations(rows);
          setFavoriteError("");
        }
      })
      .catch(() => {
        if (active)
          setFavoriteError(
            "No pudimos cargar tus favoritos. Podés publicar para cualquier socio disponible.",
          );
      });
    return () => {
      active = false;
    };
  }, [token, revision]);
  function move(next: typeof stage) {
    setStage(next);
    setError("");
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function leave() {
    if (lock.current) return;
    if ((stage === "edit" || stage === "review") && (draft.descripcion.trim() || photos.length)) {
      Alert.alert("¿Salir del pedido?", "Se perderá el borrador.", [
        { text: "Seguir", style: "cancel" },
        { text: "Salir", style: "destructive", onPress: close },
      ]);
    } else close();
  }
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function viewJobs() {
    app.refreshJobs();
    close();
    router.navigate("/jobs");
  }
  const selected = locations.find((l) => l.id === draft.ubicacion_id);
  const favorite = relations.find(
    (r) => r.socio_id === draft.socio_preferido_id,
  )?.socio;
  async function publish() {
    await run(async () => {
      const body = requestPayload(draft, locations, relations);
      try {
        await app.request("/api/pedidos", {...body, fotos:photos});
      } catch (e) {
        if (!(e instanceof ApiError) || e.status >= 500) {
          move("uncertain");
          return;
        }
        throw e;
      }
      app.refreshJobs();
      move("done");
    });
  }
  const currentAnalysis = analysis?.description === draft.descripcion && analysis?.photos === photos ? analysis.result : undefined;
  async function analyze() {
    await run(async () => {
      setAnalyzing(true); setAnalysisError(''); setAnalysis(undefined);
      try {
        const response = await app.request<unknown>('/api/analizar', {
          servicio: draft.servicio, descripcion: draft.descripcion.trim(), fotos: photos.map(photo => photo.data),
        });
        setAnalysis({description:draft.descripcion, photos, result:readAnalysis(response)});
      } catch (e) {
        setAnalysisError((e as Error).message + ' Podés continuar con tu pedido sin IA.');
      } finally { setAnalyzing(false); }
    });
  }
  async function saveAddress() {
    await run(async () => {
      const body = locationPayload(label, address, floor, reference);
      try {
        const result = await app.request<Location[] | Location>(
          "/api/ubicaciones",
          body,
        );
        const location = Array.isArray(result) ? result[0] : result;
        if (!location?.id)
          throw Error(
            "Revisá la lista de direcciones para confirmar si se guardó.",
          );
        setLocations((rows) => [...rows, location]);
        setDraft((d) => ({ ...d, ubicacion_id: location.id }));
        setAdding(false);
        setLabel("");
        setAddress("");
        setFloor("");
        setReference("");
      } catch (e) {
        if (!(e instanceof ApiError) || e.status >= 500) {
          setAdding(false);
          setRevision((r) => r + 1);
          throw Error(
            "No pudimos confirmar el guardado. Revisá la lista antes de agregar la dirección otra vez.",
          );
        }
        throw e;
      }
    });
  }
  const pick = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={{
        padding: 15,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.line,
        borderRadius: 10,
        backgroundColor: selected ? colors.tint : colors.surface,
      }}
    >
      <Copy>
        {selected ? "●  " : "○  "}
        {label}
      </Copy>
    </Pressable>
  );
  return (
    <Modal visible animationType="slide" onRequestClose={leave}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 24, gap: 16 }}
          >
            <Back disabled={busy} onPress={leave} />
            {stage === "edit" && (
              <>
                <Title>{service}</Title>
                <Field
                  label="¿Qué necesitás resolver?"
                  value={draft.descripcion}
                  editable={!busy}
                  multiline
                  maxLength={6000}
                  placeholder="Contanos qué pasa y qué trabajo necesitás."
                  onChangeText={(descripcion) =>
                    setDraft((d) => ({ ...d, descripcion }))
                  }
                />
                <Copy>Fotos del problema (opcional)</Copy>
                <View style={{flexDirection:"row",flexWrap:"wrap",gap:12}}>{photos.map((p,i)=><View key={i} style={{gap:6,width:140}}><Image source={{uri:`data:${p.mime};base64,${p.data}`}} accessibilityLabel={`Foto ${i+1}`} style={{width:140,height:110,borderRadius:14}}/><Button secondary title="Quitar foto" disabled={busy} onPress={()=>setPhotos(rows=>rows.filter((_,n)=>n!==i))}/></View>)}</View>
                <Button secondary title={`Agregar foto (${photos.length}/4)`} disabled={busy || photos.length>=4} onPress={()=>void run(async()=>{const file=await pickUpload(false);if(file)setPhotos(rows=>[...rows,file].slice(0,4));})}/>
                <View style={{gap:12, padding:16, borderRadius:14, backgroundColor:colors.surface, borderWidth:1, borderColor:colors.line}}>
                  <Copy size={20}>Orientación con IA</Copy>
                  <Copy muted>Opcional. Analiza la descripción y las fotos que adjuntaste. La estimación no es un presupuesto ni reemplaza la evaluación del profesional.</Copy>
                  <Button secondary title={analyzing ? "Analizando…" : currentAnalysis ? "Volver a analizar" : "Analizar mi problema"} disabled={busy || (!draft.descripcion.trim() && !photos.length)} onPress={()=>void analyze()}/>
                  {!!analysisError && <Copy>{analysisError}</Copy>}
                  {currentAnalysis && <>
                    <Copy>{currentAnalysis.diagnostico}</Copy>
                    <Copy>{currentAnalysis.recomendacion}</Copy>
                    <Copy>Estimación: {money(currentAnalysis.precio_min)} a {money(currentAnalysis.precio_max)}</Copy>
                    <Copy>Urgencia sugerida: {currentAnalysis.urgencia}</Copy>
                    <Button secondary title="Usar urgencia sugerida" disabled={busy} onPress={()=>setDraft(d=>({...d,urgencia:currentAnalysis.urgencia}))}/>
                  </>}
                </View>
                <Copy>Urgencia</Copy>
                <Copy muted>
                  Una urgencia más alta puede resultar más costosa.
                </Copy>
                {(["Alta", "Media", "Baja"] as const).map((urgencia) =>
                  pick(urgencia, draft.urgencia === urgencia, () =>
                    setDraft((d) => ({ ...d, urgencia })),
                  ),
                )}
                <Copy>¿Dónde es el trabajo?</Copy>
                {loading && <ActivityIndicator color={colors.accent} />}{" "}
                {!!loadError && (
                  <>
                    <Copy>{loadError}</Copy>
                    <Button
                      secondary
                      title="Reintentar direcciones"
                      onPress={() => {
                        setLoading(true);
                        setRevision((r) => r + 1);
                      }}
                    />
                  </>
                )}
                {!loading && !loadError && !locations.length && (
                  <Copy muted>Agregá una dirección para continuar.</Copy>
                )}
                {locations.map((l) =>
                  pick(
                    `${l.etiqueta} · ${l.direccion}${l.piso_depto ? " · " + l.piso_depto : ""}`,
                    draft.ubicacion_id === l.id,
                    () => setDraft((d) => ({ ...d, ubicacion_id: l.id })),
                  ),
                )}
                {!adding ? (
                  <Button
                    secondary
                    disabled={busy}
                    title="Agregar dirección"
                    onPress={() => setAdding(true)}
                  />
                ) : (
                  <View style={{ gap: 14, paddingVertical: 10 }}>
                    <Field
                      label="Nombre de la ubicación"
                      value={label}
                      onChangeText={setLabel}
                      editable={!busy}
                      placeholder="Ej.: Casa"
                      maxLength={100}
                    />
                    <AddressField
                      label="Dirección"
                      value={address}
                      onChange={setAddress}
                      disabled={busy}
                    />
                    <Field
                      label="Piso y departamento (opcional)"
                      value={floor}
                      onChangeText={setFloor}
                      editable={!busy}
                      maxLength={100}
                    />
                    <Field
                      label="Referencias (opcional)"
                      value={reference}
                      onChangeText={setReference}
                      editable={!busy}
                      maxLength={500}
                    />
                    <Button
                      disabled={busy}
                      title={busy ? "Guardando…" : "Guardar dirección"}
                      onPress={() => void saveAddress()}
                    />
                    <Button
                      secondary
                      disabled={busy}
                      title="Cancelar nueva dirección"
                      onPress={() => setAdding(false)}
                    />
                  </View>
                )}
                <Copy>¿A quién se lo ofrecés?</Copy>
                {pick(
                  "Cualquier socio disponible",
                  !draft.socio_preferido_id,
                  () => setDraft((d) => ({ ...d, socio_preferido_id: "" })),
                )}
                <Button
                  secondary
                  title="Elegir entre mis favoritos"
                  onPress={() => setChooseFavorite((v) => !v)}
                />
                {chooseFavorite &&
                  eligibleFavorites(relations, service).length === 0 && (
                    <Copy muted>
                      No tenés favoritos para este rubro. Podés agregarlos desde
                      las ofertas de tus trabajos.
                    </Copy>
                  )}
                {chooseFavorite &&
                  eligibleFavorites(relations, service).map((r) =>
                    pick(
                      `Favorito: ${r.socio!.nombre}`,
                      draft.socio_preferido_id === r.socio_id,
                      () =>
                        setDraft((d) => ({
                          ...d,
                          socio_preferido_id: r.socio_id,
                        })),
                    ),
                  )}
                {!!favoriteError && (
                  <>
                    <Copy muted>{favoriteError}</Copy>
                    <Button
                      secondary
                      title="Reintentar favoritos"
                      disabled={busy}
                      onPress={() => setRevision((r) => r + 1)}
                    />
                  </>
                )}
                <Button
                  title="Revisar pedido"
                  disabled={busy || loading || adding || !!loadError}
                  onPress={() => {
                    try {
                      requestPayload(draft, locations, relations);
                      move("review");
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                />
              </>
            )}
            {stage === "review" && (
              <>
                <Title>Revisá tu pedido</Title>
                <Copy size={22}>{service}</Copy>
                <Copy>{draft.descripcion.trim()}</Copy>
                <Copy muted>{photos.length} fotos adjuntas</Copy>
                <Copy>Urgencia: {draft.urgencia}</Copy>
                <Copy>
                  {selected?.etiqueta} · {selected?.direccion}
                </Copy>
                {!!selected?.piso_depto && <Copy>{selected.piso_depto}</Copy>}
                {!!selected?.referencias && <Copy>{selected.referencias}</Copy>}
                <Copy>
                  {favorite
                    ? `Dirigido únicamente a ${favorite.nombre}.`
                    : "Los socios cercanos a esta zona verán tu pedido primero."}
                </Copy>
                <Button
                  title={busy ? "Publicando…" : "Confirmar y publicar"}
                  disabled={busy}
                  onPress={() => void publish()}
                />
                <Button
                  secondary
                  title="Editar pedido"
                  disabled={busy}
                  onPress={() => move("edit")}
                />
              </>
            )}
            {stage === "done" && (
              <>
                <Title>Pedido publicado</Title>
                <Copy>Ya podés verlo en Mis trabajos y esperar ofertas.</Copy>
                <Button title="Ver mis trabajos" onPress={viewJobs} />
              </>
            )}
            {stage === "uncertain" && (
              <>
                <Title>Revisemos tu pedido</Title>
                <Copy>
                  Se cortó la conexión y no pudimos confirmar la respuesta. El
                  pedido podría haberse publicado. Revisá Mis trabajos antes de
                  volver a enviarlo.
                </Copy>
                <Button title="Revisar mis trabajos" onPress={viewJobs} />
              </>
            )}
            {!!error && (
              <View accessibilityRole="alert">
                <Copy>{error}</Copy>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
