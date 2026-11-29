export function withdrawalAmount(value: string): number {
  const text = value.trim();
  if (!/^\d{1,12}([.,]\d{1,2})?$/.test(text))
    throw Error('Ingresá un importe sin separadores de miles y con hasta dos decimales.');
  const [whole, fraction = ''] = text.replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw Error('El importe debe ser mayor que cero.');
  return cents;
}
export function withdrawalPayload(amount: string, destination: string, reason: string) {
  const destino = destination.trim(), motivo = reason.trim();
  if (!destino || destino.length > 300 || !motivo || motivo.length > 2000)
    throw Error('Completá el destino y el motivo del retiro.');
  return { centavos: withdrawalAmount(amount), destino, motivo };
}
