import { Back } from "../social/Back";
import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "../api";
import { useApp } from "../state";
import { Button, Copy, Title } from "../ui";
import { AddressField, Check, Field } from "./fields";
import {
  emptyDraft,
  emptySpecialty,
  registrationPayload,
  requiresArca,
  requiresLicense,
  validateStep,
  type AccountKind,
  type Draft,
} from "./model";
import { pickUpload } from "./files";
const labels = {
  cliente: "Cliente",
  socio: "Socio independiente",
  empresa: "Empresa",
};
export type RegistrationHandle = { close: () => void };
export function Registration({ ref }: { ref?: React.Ref<RegistrationHandle> }) {
  const state = useApp();
  const close = () => state.setRegister(false);
  const verify = state.register === "verify";
  const app = useApp(),
    { colors } = app;
  const [draft, setDraft] = useState(emptyDraft);
  const [step, setStep] = useState(verify ? 4 : 0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [catalog, setCatalog] = useState<{ nombre: string; activa: boolean; nota_registro?: string | null }[]>(
    [],
  );
  const [catalogError, setCatalogError] = useState("");
  const [retry, setRetry] = useState(0);
  const [choosing, setChoosing] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    api<{ nombre: string; activa: boolean; nota_registro?: string | null }[]>("/api/especialidades")
      .then((rows) => {
        if (active) {
          setCatalog(rows.filter((r) => r.activa));
          setCatalogError("");
        }
      })
      .catch(() => {
        if (active) setCatalogError("No pudimos cargar las especialidades.");
      });
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    if (step !== 4) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);
  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  function move(next: number) {
    setStep(next);
    setError("");
    scroll.current?.scrollTo({ y: 0, animated: false });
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
  function leave() {
    if (busy) return;
    if (step > 0 && step < 4) {
      Alert.alert(
        "¿Salir del registro?",
        "Se borrarán los datos que completaste.",
        [
          { text: "Seguir", style: "cancel" },
          { text: "Salir", style: "destructive", onPress: close },
        ],
      );
    } else close();
  }
  useImperativeHandle(ref, () => ({ close: leave }));
  async function next() {
    const issue = validateStep(draft, step);
    if (issue) {
      setError(issue);
      return;
    }
    if (step === 1) {
      await run(async () => {
        const result = await api<{ disponible: boolean; error?: string }>(
          "/api/usuarios/chequear-usuario?nombre_usuario=" +
            encodeURIComponent(draft.nombre_usuario.trim().toLowerCase()),
        );
        if (!result.disponible)
          throw Error(result.error || "Ese nombre de usuario ya está en uso.");
        move(draft.kind === "cliente" ? 3 : 2);
      });
    } else move(step + 1);
  }
  async function submit() {
    await run(async () => {
      const body = registrationPayload(draft);
      let result: { aviso?: string };
      try {
        result = await api("/api/usuarios/registro", undefined, body, 120000);
      } catch (e) {
        if (!(e instanceof ApiError))
          setNotice(
            "Si recibiste el código por email, usá «Ya tengo una cuenta por verificar» para continuar sin repetir el registro.",
          );
        throw e;
      }
      setEmail(body.email);
      setNotice(result.aviso || "Te enviamos un código de 6 dígitos.");
      setResendAt(Date.now() + 60000);
      setNow(Date.now());
      setDraft(emptyDraft(draft.kind));
      move(4);
    });
  }
  async function attach(key: "dni_foto" | "foto_perfil" | "documento_fiscal") {
    await run(async () => {
      const file = await pickUpload(key === "documento_fiscal");
      if (file) update(key, file);
    });
  }
  const field = (
    key:
      | "nombre"
      | "telefono"
      | "email"
      | "nombre_usuario"
      | "password"
      | "confirm"
      | "codigo_referido"
      | "fecha_nacimiento"
      | "dni"
      | "experiencia",
    label: string,
    props: Partial<React.ComponentProps<typeof Field>> = {},
  ) => (
    <Field
      label={label}
      value={draft[key]}
      onChangeText={(v) => update(key, v)}
      editable={!busy}
      {...props}
    />
  );
  const professional = draft.kind !== "cliente",
    company = draft.kind === "empresa";
  const remaining = Math.max(0, Math.ceil((resendAt - now) / 1000));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 24, gap: 18 }}
        >
          <View
            style={{
              flexDirection: "column-reverse",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Copy muted>
              {step < 4
                ? "Crear cuenta"
                : step === 4
                  ? "Verificar email"
                  : "Cuenta creada"}
            </Copy>
            <Back disabled={busy} onPress={leave} />
          </View>
          {step === 0 && (
            <>
              <Title>¿Cómo querés usar Chamba?</Title>
              {(Object.keys(labels) as AccountKind[]).map((kind) => (
                <Button
                  key={kind}
                  title={labels[kind]}
                  secondary={draft.kind !== kind}
                  onPress={() => {
                    setDraft(emptyDraft(kind));
                    move(1);
                  }}
                />
              ))}
              <Button
                secondary
                title="Ya tengo una cuenta por verificar"
                onPress={() => {
                  setEmail("");
                  setNotice(
                    "Ingresá el email de tu cuenta y pedí un nuevo código.",
                  );
                  move(4);
                }}
              />
            </>
          )}
          {step === 1 && (
            <>
              <Title>{company ? "Tu empresa" : "Tu cuenta"}</Title>
              <Copy muted>
                1 de {professional ? "3" : "2"} · {labels[draft.kind]}
              </Copy>
              {field(
                "nombre",
                company ? "Nombre comercial *" : "Nombre completo *",
                { maxLength: 100, autoComplete: "name" },
              )}
              {!company&&field("fecha_nacimiento","Fecha de nacimiento *",{maxLength:10,placeholder:"DD/MM/AAAA",keyboardType:"numbers-and-punctuation",autoCorrect:false})}
              {field("telefono", "Teléfono *", {
                keyboardType: "phone-pad",
                autoComplete: "tel",
              })}
              {field("email", "Email *", {
                keyboardType: "email-address",
                autoCapitalize: "none",
                autoCorrect: false,
                autoComplete: "email",
                maxLength: 254,
              })}
              {field("nombre_usuario", "Nombre de usuario *", {
                autoCapitalize: "none",
                autoCorrect: false,
                maxLength: 20,
                placeholder: "Letras, números o guion bajo",
              })}
              {professional&&field("codigo_referido","Código de invitación (opcional)",{maxLength:18,autoCapitalize:"characters",autoCorrect:false,placeholder:"RF…"})}
              {field("password", "Contraseña *", {
                secureTextEntry: true,
                autoCapitalize: "none",
                autoComplete: "new-password",
                placeholder: "7 o más caracteres: letra, número y símbolo",
              })}
              {field("confirm", "Repetí la contraseña *", {
                secureTextEntry: true,
                autoCapitalize: "none",
                autoComplete: "new-password",
              })}
              <AddressField
                label={
                  company ? "Domicilio operativo *" : "Dirección donde vivís *"
                }
                value={draft.direccion_residencia}
                onChange={(v) => update("direccion_residencia", v)}
                disabled={busy}
              />
            </>
          )}
          {step === 2 && (
            <>
              <Title>{company ? "Datos de la empresa" : "Tu actividad profesional"}</Title>
              <Copy muted>2 de 3</Copy>
              {company && (
                <>
                  {(
                    [
                      "razon_social",
                      "cuit",
                      "domicilio_fiscal",
                      "representante",
                      "cargo",
                    ] as const
                  ).map((key, i) => (
                    <Field
                      key={key}
                      label={
                        [
                          "Razón social *",
                          "CUIT *",
                          "Domicilio fiscal *",
                          "Nombre del responsable *",
                          "Cargo del responsable *",
                        ][i]
                      }
                      value={draft.empresa[key]}
                      onChangeText={(v) =>
                        update("empresa", { ...draft.empresa, [key]: v })
                      }
                      editable={!busy}
                      keyboardType={key === "cuit" ? "number-pad" : "default"}
                      maxLength={
                        key === "razon_social"
                          ? 200
                          : key === "domicilio_fiscal"
                            ? 300
                            : key === "cuit"
                              ? 13
                              : 100
                      }
                    />
                  ))}
                </>
              )}
              {field("dni", company ? "DNI del responsable *" : "DNI *", {
                keyboardType: "number-pad",
                maxLength: 10,
              })}
              {field(
                "experiencia",
                company
                  ? "Experiencia de la empresa *"
                  : "Años de experiencia *",
                { placeholder: "Ej.: 8 años" },
              )}
              <AddressField
                label="Zona de trabajo (opcional)"
                value={draft.direccion_trabajo}
                onChange={(v) => update("direccion_trabajo", v)}
                disabled={busy}
              />
              {catalogError && (
                <>
                  <Copy>{catalogError}</Copy>
                  <Button
                    secondary
                    title="Reintentar especialidades"
                    onPress={() => setRetry((r) => r + 1)}
                  />
                </>
              )}
              {draft.specialties.map((s, index) => (
                <View
                  key={index}
                  style={{
                    gap: 12,
                    paddingVertical: 12,
                    borderTopWidth: 1,
                    borderColor: colors.line,
                  }}
                >
                  <Button
                    secondary
                    disabled={busy || !catalog.length}
                    title={
                      s.especialidad ||
                      (!catalog.length
                        ? "Cargando especialidades…"
                        : "Elegí una especialidad *")
                    }
                    onPress={() =>
                      setChoosing(choosing === index ? null : index)
                    }
                  />
                  {choosing === index &&
                    catalog
                      .filter(
                        (c) =>
                          !draft.specialties.some(
                            (other, i) =>
                              i !== index && other.especialidad === c.nombre,
                          ),
                      )
                      .map((c) => (
                        <Button
                          key={c.nombre}
                          secondary
                          title={c.nombre}
                          onPress={() => {
                            update(
                              "specialties",
                              draft.specialties.map((r, i) =>
                                i === index
                                  ? {
                                      ...emptySpecialty(),
                                      especialidad: c.nombre,
                                    }
                                  : r,
                              ),
                            );
                            setChoosing(null);
                          }}
                        />
                      ))}
                  {!!catalog.find((c) => c.nombre === s.especialidad)?.nota_registro && (
                    <Copy muted>{catalog.find((c) => c.nombre === s.especialidad)?.nota_registro}</Copy>
                  )}
                  {!company && requiresLicense(s.especialidad) && (
                    <>
                      {(["matricula", "organismo"] as const).map((key, i) => (
                        <Field
                          key={key}
                          label={
                            i === 0
                              ? "Número de matrícula *"
                              : "Organismo que la otorgó *"
                          }
                          value={s[key]}
                          editable={!busy}
                          maxLength={200}
                          onChangeText={(v) =>
                            update(
                              "specialties",
                              draft.specialties.map((r, j) =>
                                j === index ? { ...r, [key]: v } : r,
                              ),
                            )
                          }
                        />
                      ))}
                    </>
                  )}
                  {index > 0 && (
                    <Button
                      secondary
                      disabled={busy}
                      title="Quitar especialidad"
                      onPress={() => {
                        update(
                          "specialties",
                          draft.specialties.filter((_, i) => i !== index),
                        );
                        setChoosing(null);
                      }}
                    />
                  )}
                </View>
              ))}
              {!company && draft.specialties.length < 10 && (
                <Button
                  secondary
                  disabled={busy}
                  title="Agregar otra especialidad"
                  onPress={() => {
                    update("specialties", [
                      ...draft.specialties,
                      emptySpecialty(),
                    ]);
                    setChoosing(draft.specialties.length);
                  }}
                />
              )}
              {company && (
                <>
                  <Check
                    disabled={busy}
                    label="Estoy autorizado a administrar esta empresa"
                    value={draft.empresa.autorizado}
                    onChange={(v) =>
                      update("empresa", { ...draft.empresa, autorizado: v })
                    }
                  />
                  <Check
                    disabled={busy}
                    label="Todos mis profesionales cuentan con matrícula en los rubros exigidos"
                    value={draft.empresa.profesionales_matriculados}
                    onChange={(v) =>
                      update("empresa", {
                        ...draft.empresa,
                        profesionales_matriculados: v,
                      })
                    }
                  />
                </>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <Title>{professional ? "Tus documentos" : "Todo listo"}</Title>
              <Copy muted>{professional ? "3 de 3" : "2 de 2"}</Copy>
              {professional ? (
                <>
                  {(
                    [
                      "dni_foto",
                      "foto_perfil",
                      ...(!company ? ["documento_fiscal"] : []),
                    ] as ("dni_foto" | "foto_perfil" | "documento_fiscal")[]
                  ).map((key) => (
                    <View key={key} style={{ gap: 8 }}>
                      <Copy>
                        {key === "dni_foto"
                          ? company
                            ? "DNI del responsable (frente) *"
                            : "DNI (frente) *"
                          : key === "foto_perfil"
                            ? company
                              ? "Logo de la empresa *"
                              : "Foto de perfil *"
                            : `Constancia de inscripción en ARCA (monotributo / responsable inscripto)${requiresArca(draft) ? " *" : " (opcional)"}`}
                      </Copy>
                      {draft[key] && <Copy muted>{draft[key]!.name}</Copy>}
                      <Button
                        secondary
                        disabled={busy}
                        title={
                          draft[key] ? "Cambiar archivo" : "Seleccionar archivo"
                        }
                        onPress={() => void attach(key)}
                      />
                      {draft[key] && (
                        <Button
                          secondary
                          disabled={busy}
                          title="Quitar archivo"
                          onPress={() => update(key, undefined)}
                        />
                      )}
                    </View>
                  ))}
                  {requiresArca(draft) && (
                    <Copy muted size={13}>
                      La constancia de ARCA es obligatoria para los rubros que
                      exigen matrícula.
                    </Copy>
                  )}
                </>
              ) : (
                <Copy>
                  Vas a crear tu cuenta de Cliente con {draft.email.trim()}.
                </Copy>
              )}
              <Copy muted size={13}>
                {professional
                  ? "Enviaremos tus datos para revisión y un código a tu email."
                  : "Te enviaremos un código para confirmar tu email."}
              </Copy>
            </>
          )}
          {step === 4 && (
            <>
              <Title>Confirmá tu email</Title>
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                editable={!busy}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label="Código de 6 dígitos"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, ""))}
                editable={!busy}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
              />
              <Button
                disabled={busy || code.length !== 6 || !email.trim()}
                title={busy ? "Procesando…" : "Confirmar email"}
                onPress={() =>
                  void run(async () => {
                    await api("/api/verificar-codigo", undefined, {
                      email: email.trim().toLowerCase(),
                      codigo: code,
                      tipo: "registro",
                    });
                    setCode("");
                    setNotice("");
                    move(5);
                  })
                }
              />
              <Button
                secondary
                disabled={busy || remaining > 0 || !email.trim()}
                title={
                  remaining
                    ? `Reenviar código en ${remaining}s`
                    : "Enviar nuevo código"
                }
                onPress={() =>
                  void run(async () => {
                    await api("/api/enviar-codigo", undefined, {
                      identificador: email.trim().toLowerCase(),
                      tipo: "registro",
                    });
                    setResendAt(Date.now() + 60000);
                    setNow(Date.now());
                    setNotice("Te enviamos un nuevo código.");
                  })
                }
              />
            </>
          )}
          {step === 5 && (
            <>
              <Title>Email confirmado</Title>
              <Copy>
                Ya podés ingresar y pedir servicios. Si te registraste como
                Socio o Empresa, tu perfil profesional queda en revisión.
              </Copy>
              <Button
                title="Ingresar"
                onPress={() => {
                  close();
                  app.setLogin(true);
                }}
              />
            </>
          )}
          {!!notice && <Copy muted>{notice}</Copy>}
          {!!error && (
            <View accessibilityRole="alert">
              <Copy>{error}</Copy>
            </View>
          )}
          {step > 0 && step < 4 && (
            <>
              <Button
                disabled={busy}
                title={
                  busy
                    ? "Procesando…"
                    : step === 3
                      ? professional
                        ? "Enviar solicitud"
                        : "Crear cuenta"
                      : "Continuar"
                }
                onPress={() => void (step === 3 ? submit() : next())}
              />
              <Button
                disabled={busy}
                secondary
                title="Atrás"
                onPress={() => {
                  setChoosing(null);
                  move(step === 3 && !professional ? 1 : step - 1);
                }}
              />
              {!!notice && (
                <Button
                  secondary
                  disabled={busy}
                  title="Ya tengo una cuenta por verificar"
                  onPress={() => {
                    setEmail(draft.email.trim().toLowerCase());
                    setDraft(emptyDraft(draft.kind));
                    move(4);
                  }}
                />
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
