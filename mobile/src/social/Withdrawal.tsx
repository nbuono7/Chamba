import React, { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../state';
import { ApiError } from '../api';
import { storage } from '../storage';
import { Button, Copy } from '../ui';
import { Field } from '../registration/fields';
import { money } from '../domain';
import { withdrawalPayload } from './withdrawal';

type Pending = ReturnType<typeof withdrawalPayload> & { request_id: string };
export function Withdrawal({ done }: { done: () => void }) {
  const app = useApp();
  const key = `withdrawal-${app.user!.id}`;
  const lock = useRef(false);
  const [pending, setPending] = useState<Pending>();
  const [amount, setAmount] = useState(''), [destination, setDestination] = useState('');
  const [reason, setReason] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false), [success, setSuccess] = useState(false);
  useEffect(() => {
    let active = true;
    storage.get(key).then(value => {
      if (!active) return;
      if (value) setPending(JSON.parse(value));
      setReady(true);
    }).catch(() => { if (active) setError('No pudimos recuperar el estado del retiro. Volvé a abrir esta sección.'); });
    return () => { active = false; };
  }, [key]);
  async function send(payload: Pending) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      // Save before sending. Retries, even after reopening, use the same operation.
      await storage.set(key, JSON.stringify(payload));
      setPending(payload);
      await app.request('/api/saldo/retirar', { ...payload, password });
      await storage.remove(key);
      setPassword(''); setSuccess(true);
    } catch (e) {
      setPassword('');
      const rejected = e instanceof ApiError && ((e.status === 403 && !pending) || (e.status === 409 && ['Saldo disponible insuficiente.', 'Importe inválido.', 'Completá importe, destino y motivo.'].includes(e.message)));
      if (rejected) {
        try { await storage.remove(key); setPending(undefined); } catch { /* Preserve the request until local cleanup succeeds. */ }
      }
      setError((e as Error).message + ' Reingresá tu contraseña para reintentar esta misma solicitud.');
    } finally { lock.current = false; setBusy(false); }
  }
  function review() {
    try {
      const payload = pending || { ...withdrawalPayload(amount, destination, reason), request_id: randomUUID() };
      Alert.alert('Confirmar retiro simulado', `${money(payload.centavos / 100)}\nDestino: ${payload.destino}\nNo se enviará dinero real.`, [
        { text: 'Volver', style: 'cancel' }, { text: 'Confirmar', onPress: () => void send(payload) },
      ]);
    } catch (e) { setError((e as Error).message); }
  }
  if (success) return <View style={{ gap: 16 }}><Copy size={22}>Retiro simulado registrado</Copy><Copy>No se envió dinero real. Podés consultar el movimiento en tu billetera.</Copy><Button title="Volver a la billetera" onPress={done} /></View>;
  return <View style={{ gap: 16, paddingVertical: 16 }}>
    <Copy size={22}>Retirar saldo simulado</Copy>
    <Copy muted>No se envía dinero real. El servidor verifica el saldo disponible al confirmar.</Copy>
    {pending ? <><Copy>Solicitud pendiente: {money(pending.centavos / 100)}</Copy><Copy>Destino: {pending.destino}</Copy><Copy>Motivo: {pending.motivo}</Copy><Copy muted>El reintento conserva la misma solicitud para evitar un segundo retiro.</Copy></> : <>
      <Field label="Importe en pesos" placeholder="1000,50" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} editable={ready && !busy} maxLength={15} />
      <Field label="Destino (alias, CBU o CVU)" value={destination} onChangeText={setDestination} editable={ready && !busy} maxLength={300} autoCapitalize="none" />
      <Field label="Motivo" value={reason} onChangeText={setReason} editable={ready && !busy} maxLength={2000} multiline />
    </>}
    <Field label="Confirmá con tu contraseña" secureTextEntry value={password} onChangeText={setPassword} editable={ready && !busy} autoCapitalize="none" autoCorrect={false} maxLength={200} />
    {!!error && <Copy>{error}</Copy>}
    <Button title={busy ? 'Procesando…' : pending ? 'Reintentar retiro simulado' : 'Revisar retiro simulado'} disabled={!ready || busy || !password} onPress={review} />
    <Button secondary title="Volver a la billetera" disabled={busy} onPress={done} />
  </View>;
}
