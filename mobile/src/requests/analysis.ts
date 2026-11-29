export type Analysis = {
  diagnostico: string;
  recomendacion: string;
  urgencia: 'Alta' | 'Media' | 'Baja';
  precio_min: number;
  precio_max: number;
};
export function readAnalysis(value: unknown): Analysis {
  if (!value || typeof value !== 'object') throw Error('No recibimos una orientación válida. Podés continuar sin IA.');
  const r = value as Record<string, unknown>;
  if (!['Alta', 'Media', 'Baja'].includes(String(r.urgencia)) ||
      typeof r.diagnostico !== 'string' || !r.diagnostico.trim() || r.diagnostico.length > 6000 ||
      typeof r.recomendacion !== 'string' || r.recomendacion.length > 6000 ||
      typeof r.precio_min !== 'number' || !Number.isFinite(r.precio_min) || r.precio_min < 0 ||
      typeof r.precio_max !== 'number' || !Number.isFinite(r.precio_max) || r.precio_max < r.precio_min || r.precio_max > 100000000)
    throw Error('No recibimos una orientación válida. Podés continuar sin IA.');
  return { diagnostico: r.diagnostico, recomendacion: r.recomendacion, urgencia: r.urgencia as Analysis['urgencia'], precio_min: r.precio_min, precio_max: r.precio_max };
}
