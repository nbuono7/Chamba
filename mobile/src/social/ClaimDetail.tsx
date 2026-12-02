import { formatDate } from "../dates";
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { api } from '../api';
import { useApp } from '../state';
import { Button, Copy } from '../ui';

type Detail = {
  tipo: string; estado: string; descripcion: string; descargo?: string;
  resolucion?: string; created_at: string; descargo_hasta?: string; creado_por: string;
  personas: { id: string; nombre: string; nombre_usuario?: string }[];
  adjuntos: { id: string; nombre: string; url?: string }[];
  historial: { accion: string; created_at: string; datos?: { motivo?: string } }[];
};
function Photo({ url, name, open }: { url: string; name: string; open: () => void }) {
  const [failed, setFailed] = useState(false);
  return failed ? <Copy>No pudimos cargar esta imagen. Tocá Actualizar para volver a intentar.</Copy> :
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Ampliar ${name}`}>
      <Image source={{ uri: url }} accessibilityLabel={name} onError={() => setFailed(true)} resizeMode="contain" style={{ width: '100%', height: 200, borderRadius: 12 }} />
      <Copy muted>{name || 'Imagen adjunta'} · Tocar para ampliar</Copy>
    </Pressable>;
}
export function ClaimDetail({ id, done }: { id: string; done: () => void }) {
  const { token, colors } = useApp();
  const [data, setData] = useState<Detail>();
  const [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0), [photo, setPhoto] = useState<string>();
  useEffect(() => {
    let active = true;
    api<Detail>(`/api/reclamos/${encodeURIComponent(id)}`, token)
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, token, revision]);
  return <View style={{ gap: 16, paddingVertical: 16 }}>
    <Button secondary title="‹ Mis reclamos" onPress={done} />
    <Copy size={24}>Detalle del reclamo</Copy>
    <Button secondary title="Actualizar" disabled={loading} onPress={() => { setPhoto(undefined); setData(undefined); setLoading(true); setRevision(n => n + 1); }} />
    {loading && <ActivityIndicator color={colors.accent} />}
    {!!error && <Copy>{error}</Copy>}
    {data && <>
      <Copy size={20}>{data.tipo === 'dinero' ? 'Reclamo de dinero' : 'Reclamo de conducta'}</Copy>
      <Copy muted>{data.estado.replaceAll('_', ' ')} · {formatDate(data.created_at, 'datetime')}</Copy>
      {data.personas.map(person => <View key={person.id} style={{ gap: 4 }}>
        <Copy>{person.nombre}{person.nombre_usuario ? ` (@${person.nombre_usuario})` : ''}</Copy>
        <Copy muted>{person.id === data.creado_por ? 'Presentó el reclamo' : 'Recibió el reclamo'}</Copy>
      </View>)}
      <Copy size={20}>Descripción</Copy><Copy>{data.descripcion}</Copy>
      <Copy size={20}>Descargo</Copy><Copy>{data.descargo || 'Todavía no se presentó un descargo.'}</Copy>
      {!!data.descargo_hasta && <Copy muted>Plazo: {formatDate(data.descargo_hasta, 'datetime')}</Copy>}
      <Copy size={20}>Imágenes adjuntas</Copy>
      {!data.adjuntos.length && <Copy muted>Sin imágenes adjuntas.</Copy>}
      {data.adjuntos.map(file => file.url ? <Photo key={`${revision}-${file.id}`} url={file.url} name={file.nombre} open={() => setPhoto(file.url)} /> : <Copy key={file.id}>Imagen no disponible. Volvé a actualizar.</Copy>)}
      {!!data.resolucion && <><Copy size={20}>Resolución</Copy><Copy>{data.resolucion}</Copy></>}
      <Copy size={20}>Historial</Copy>
      {!data.historial.length && <Copy muted>Sin movimientos registrados.</Copy>}
      {data.historial.map((event, index) => <View key={index} style={{ gap: 4, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}>
        <Copy>{event.accion.replaceAll('_', ' ')}</Copy>
        <Copy muted>{formatDate(event.created_at, 'datetime')}</Copy>
        {!!event.datos?.motivo && <Copy>{event.datos.motivo}</Copy>}
      </View>)}
    </>}
    <Modal visible={!!photo} animationType="fade" onRequestClose={() => setPhoto(undefined)}>
      <View style={{ flex: 1, backgroundColor: colors.background, padding: 24, paddingTop: 60, paddingBottom: 40 }}>
        <Button secondary title="‹ Volver al reclamo" onPress={() => setPhoto(undefined)} />
        {!!photo && <Image accessibilityLabel="Imagen del reclamo ampliada" source={{ uri: photo }} resizeMode="contain" style={{ flex: 1 }} />}
      </View>
    </Modal>
  </View>;
}
