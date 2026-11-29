export type ClaimWork = { id: string; servicio: string; created_at: string; usuario_id: string; profesional_id?: string; custodia?: { estado: string; reclamo_hasta?: string } };
export function canClaimMoney(work: ClaimWork | undefined, userId: string | undefined, now: number): boolean {
  return !!userId && !!work && work.usuario_id === userId && work.custodia?.estado === 'retenido' && !!work.custodia.reclamo_hasta && Date.parse(work.custodia.reclamo_hasta) > now;
}
