export type Offer = {
  id: string;
  pedido_id: string;
  socio_id: string;
  socio_nombre: string;
  precio_ofertado: number;
  precio_neto: number;
  comision: number;
  estado: string;
  ultima_oferta_de: string;
  es_empresa?: boolean;
  rep_promedio?: number;
  trabajos_completados?: number;
};
export type FeeConfig = {
  comision_pct: number;
  piso_comision: number;
  precio_minimo: number;
};
export function parsePrice(text: string, config: FeeConfig) {
  const raw = text.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(raw))
    throw Error("Ingresá un monto en pesos enteros, sin centavos.");
  const value = Number(raw.replace(/\./g, ""));
  if (
    !Number.isSafeInteger(value) ||
    value < config.precio_minimo ||
    value > 100000000
  )
    throw Error(`El precio mínimo es $${config.precio_minimo}.`);
  return value;
}
export function feeQuote(price: number, config: FeeConfig) {
  const comision = Math.max(
    Math.round(price * config.comision_pct) / 100,
    config.piso_comision,
  );
  return { comision, neto: Math.max(0, price - comision) };
}
export function offerActions(
  offer: Offer,
  job: { usuario_id?: string; estado: string },
  user: { id: string; tipo: string; estado: string },
) {
  const active =
    job.estado === "nuevo" &&
    ["pendiente", "negociando"].includes(offer.estado);
  const customer = job.usuario_id === user.id;
  const provider =
    offer.socio_id === user.id &&
    !customer &&
    user.tipo === "socio" &&
    user.estado === "aprobado";
  return {
    counter: active && (customer || provider),
    agree: active && provider && offer.ultima_oferta_de === "cliente",
    checkout: active && customer && offer.ultima_oferta_de === "socio",
  };
}
