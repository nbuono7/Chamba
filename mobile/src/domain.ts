export type Mode = "cliente" | "profesional";
export type User = {
  id: string;
  nombre: string;
  email: string;
  nombre_usuario?: string;
  telefono?: string;
  tipo: "cliente" | "socio" | "admin";
  estado: string;
  empresa?: { razon_social: string } | null;
  especialidad?: string;
};
export type Job = {
  id: string;
  usuario_id: string;
  profesional_id?: string;
  servicio: string;
  descripcion: string;
  estado: string;
  chat_habilitado?: boolean;
  codigo_usado?: boolean;
  codigo_verificacion?: string;
  revision?: number;
  interlocutor_nombre?: string;
  es_favorito?: boolean;
  dirigido_favorito?: boolean;
  urgencia?: string;
  precio_cliente?: number;
  zona?: string;
};
export function canProvide(user: User | null) {
  return user?.tipo === "socio" && user.estado === "aprobado";
}
export function accountLabel(user: User | null) {
  return user?.empresa
    ? "Empresa"
    : user?.tipo === "socio"
      ? "Socio"
      : "Cliente";
}
export function reviewNotice(user: User | null) {
  return user?.tipo === "socio" && user.estado === "pendiente"
    ? `Tu cuenta de ${accountLabel(user)} está en revisión. Mientras tanto, podés pedir servicios si los necesitás.`
    : null;
}
export function ownJobs(rows: Job[], user: User, mode: Mode) {
  return rows.filter((j) =>
    mode === "cliente"
      ? j.usuario_id === user.id
      : j.profesional_id === user.id,
  );
}
export const money = (v: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(v);

export function chatOpen(job: Job) {
  return (
    job.chat_habilitado === true &&
    !job.codigo_usado &&
    job.estado === "en_proceso"
  );
}

export function chatReadable(job: Job) {
 return chatOpen(job) || (!!job.profesional_id && (job.revision || 0)>0 && (!!job.codigo_usado || ["completado","cancelado"].includes(job.estado)));
}
