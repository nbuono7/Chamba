import React, { useEffect, useRef, useState } from "react";
import { Alert, View, Image } from "react-native";
import { useApp } from "../state";
import { api } from "../api";
import { Folder } from "./Folder";
import { pickUpload } from "../registration/files";
import type { Upload } from "../registration/model";
import { Copy, Button } from "../ui";
import { AddressField, Field } from "../registration/fields";
import {
  locationPayload,
  type Location,
  type Relation,
} from "../requests/model";
export function ProfileInfo() {
  const app = useApp();
  const { token, user } = app;
  const [photo, setPhoto] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<Upload>();
  const [locations, setLocations] = useState<Location[]>([]);
  const [favorites, setFavorites] = useState<Relation[]>([]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [floor, setFloor] = useState("");
  const [reference, setReference] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Location[]>("/api/ubicaciones", token),
      api<Relation[]>("/api/relaciones-socio", token),
      api<{url:string|null}>("/api/perfil/foto", token),
    ])
      .then(([l, f, picture]) => {
        if (active) {
          setPhoto(picture.url);
          setLocations(l);
          setFavorites(f.filter((x) => x.tipo === "favorito"));
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [token, revision]);
  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      setRevision((x) => x + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      {!!error && (
        <>
          <Copy>{error}</Copy>
          <Button
            title="Reintentar"
            onPress={() => setRevision((v) => v + 1)}
          />
        </>
      )}

      <View style={{alignItems:"center",gap:12,paddingVertical:12}}>
        {photo ? <Image source={{uri:photo}} accessibilityLabel="Foto de perfil" style={{width:96,height:96,borderRadius:48}} /> : <View style={{width:96,height:96,borderRadius:48,backgroundColor:app.colors.tint,alignItems:"center",justifyContent:"center"}}><Copy size={32}>{user?.nombre?.slice(0,1)}</Copy></View>}
      </View>
      <Folder title="Foto de perfil" icon="camera-outline">
        {candidate && <Image source={{uri:`data:${candidate.mime};base64,${candidate.data}`}} accessibilityLabel="Vista previa de la nueva foto" style={{width:128,height:128,borderRadius:64,alignSelf:"center"}} />}
        <Button secondary title={photo ? "Elegir otra foto" : "Agregar foto"} disabled={busy} onPress={()=>void run(async()=>{const file=await pickUpload(false);if(file)setCandidate(file);})}/>
        {candidate && <><Button title="Guardar foto" disabled={busy} onPress={()=>void run(async()=>{await app.request("/api/perfil/foto",{foto:candidate});setCandidate(undefined);})}/><Button secondary title="Cancelar" disabled={busy} onPress={()=>setCandidate(undefined)}/></>}
      </Folder>
      <Folder title="Datos de mi cuenta" icon="person-outline">
      <Copy>Nombre: {user?.nombre}</Copy>
      <Copy>Usuario: {user?.nombre_usuario || "—"}</Copy>
      <Copy>Email: {user?.email}</Copy>
      {!!user?.telefono && <Copy>Teléfono: {user.telefono}</Copy>}
      {!!user?.especialidad && <Copy>Especialidades: {user.especialidad}</Copy>}
      {!!user?.empresa && (
        <Copy>Razón social: {user.empresa.razon_social}</Copy>
      )}
      </Folder>
      <Folder title="Mis ubicaciones" icon="location-outline">
      {locations.map((l) => (
        <View key={l.id} style={{ gap: 8, paddingVertical: 8 }}>
          <Copy>
            {l.etiqueta}
            {l.predeterminada ? " · Principal" : ""}
          </Copy>
          <Copy muted>
            {l.direccion}
            {l.piso_depto ? " · " + l.piso_depto : ""}
          </Copy>
          {!!l.referencias && <Copy muted>{l.referencias}</Copy>}
          {!l.predeterminada && (
            <Button
              secondary
              disabled={busy}
              title="Usar como principal"
              onPress={() =>
                void run(() =>
                  app.request(
                    "/api/ubicaciones/" + l.id + "/predeterminada",
                    {},
                    "PATCH",
                  ),
                )
              }
            />
          )}
          <Button
            secondary
            disabled={busy}
            title="Quitar ubicación"
            onPress={() =>
              Alert.alert("¿Quitar ubicación?", l.direccion, [
                { text: "Cancelar", style: "cancel" },
                {
                  text: "Quitar",
                  style: "destructive",
                  onPress: () =>
                    void run(() =>
                      app.request(
                        "/api/ubicaciones/" + l.id,
                        undefined,
                        "DELETE",
                      ),
                    ),
                },
              ])
            }
          />
        </View>
      ))}
      {adding ? (
        <>
          <Field
            label="Nombre de ubicación"
            value={label}
            onChangeText={setLabel}
            editable={!busy}
          />
          <AddressField
            label="Dirección"
            value={address}
            onChange={setAddress}
            disabled={busy}
          />
          <Field
            label="Piso/departamento (opcional)"
            value={floor}
            onChangeText={setFloor}
            editable={!busy}
          />
          <Field
            label="Referencias (opcional)"
            value={reference}
            onChangeText={setReference}
            editable={!busy}
          />
          <Button
            disabled={busy}
            title="Guardar ubicación"
            onPress={() =>
              void run(async () => {
                await app.request(
                  "/api/ubicaciones",
                  locationPayload(label, address, floor, reference),
                );
                setAdding(false);
                setLabel("");
                setAddress("");
                setFloor("");
                setReference("");
              })
            }
          />
          <Button
            secondary
            disabled={busy}
            title="Cancelar"
            onPress={() => setAdding(false)}
          />
        </>
      ) : (
        <Button
          secondary
          title="Agregar ubicación"
          onPress={() => setAdding(true)}
        />
      )}
      </Folder>
      <Folder title="Mis favoritos" icon="star-outline">
      {!favorites.length && (
        <Copy muted>
          Agregá Socios o Empresas desde las ofertas de tus trabajos.
        </Copy>
      )}
      {favorites.map((f) => (
        <View key={f.socio_id} style={{ gap: 8 }}>
          <Copy>{f.socio?.nombre || "Profesional no disponible"}</Copy>
          <Copy muted>{f.socio?.especialidad}</Copy>
          <Button
            secondary
            disabled={busy}
            title="Quitar de favoritos"
            onPress={() =>
              void run(() =>
                app.request(
                  "/api/relaciones-socio/" + f.socio_id,
                  undefined,
                  "DELETE",
                ),
              )
            }
          />
        </View>
      ))}
      </Folder>
    </View>
  );
}
