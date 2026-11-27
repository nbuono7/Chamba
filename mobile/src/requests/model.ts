export type Location = {
  id: string;
  etiqueta: string;
  direccion: string;
  piso_depto?: string;
  referencias?: string;
  predeterminada?: boolean;
};
export type Relation = {
  tipo: string;
  socio_id: string;
  socio?: { nombre: string; especialidad?: string } | null;
};
export type RequestDraft = {
  servicio: string;
  descripcion: string;
  ubicacion_id: string;
  urgencia: "Alta" | "Media" | "Baja";
  socio_preferido_id: string;
};
export function eligibleFavorites(rows: Relation[], service: string) {
  return rows.filter(
    (r) =>
      r.tipo === "favorito" &&
      r.socio?.especialidad
        ?.split(",")
        .map((s) => s.trim())
        .includes(service),
  );
}
export function requestPayload(
  d: RequestDraft,
  locations: Location[],
  relations: Relation[],
) {
  if (!d.servicio.trim()) throw Error("Elegí una especialidad.");
  if (!d.descripcion.trim() || d.descripcion.trim().length > 6000)
    throw Error("Describí el problema en hasta 6.000 caracteres.");
  if (!locations.some((l) => l.id === d.ubicacion_id))
    throw Error("Elegí una dirección de tu cuenta.");
  if (!["Alta", "Media", "Baja"].includes(d.urgencia))
    throw Error("Elegí una urgencia válida.");
  if (
    d.socio_preferido_id &&
    !eligibleFavorites(relations, d.servicio).some(
      (r) => r.socio_id === d.socio_preferido_id,
    )
  )
    throw Error("Elegí un favorito de esta especialidad.");
  return {
    servicio: d.servicio,
    descripcion: d.descripcion.trim(),
    ubicacion_id: d.ubicacion_id,
    urgencia: d.urgencia,
    ...(d.socio_preferido_id
      ? { socio_preferido_id: d.socio_preferido_id }
      : {}),
  };
}
export function locationPayload(
  etiqueta: string,
  direccion: string,
  piso_depto: string,
  referencias: string,
) {
  if (!etiqueta.trim() || !direccion.trim())
    throw Error("Completá el nombre y la dirección.");
  return {
    etiqueta: etiqueta.trim(),
    direccion: direccion.trim(),
    piso_depto: piso_depto.trim(),
    referencias: referencias.trim(),
    tipo: "otra",
  };
}
