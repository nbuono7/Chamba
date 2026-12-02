export type AccountKind = "cliente" | "socio" | "empresa";
export type Upload = { data: string; mime: string; name: string };
export type Specialty = {
  especialidad: string;
  matricula: string;
  organismo: string;
};
export type Draft = {
  kind: AccountKind;
  nombre: string;
  codigo_referido: string;
  fecha_nacimiento: string;
  email: string;
  telefono: string;
  nombre_usuario: string;
  password: string;
  confirm: string;
  direccion_residencia: string;
  direccion_trabajo: string;
  dni: string;
  experiencia: string;
  specialties: Specialty[];
  empresa: {
    razon_social: string;
    cuit: string;
    domicilio_fiscal: string;
    representante: string;
    cargo: string;
    autorizado: boolean;
    profesionales_matriculados: boolean;
  };
  dni_foto?: Upload;
  foto_perfil?: Upload;
  documento_fiscal?: Upload;
};
export const requiresLicense = (name: string) =>
  ["Gas", "Electricidad", "Plomería"].includes(name);
export const requiresArca = (draft: Draft) =>
  draft.kind === "socio" &&
  draft.specialties.some((s) => requiresLicense(s.especialidad));
export const emptySpecialty = (): Specialty => ({
  especialidad: "",
  matricula: "",
  organismo: "",
});
export function emptyDraft(kind: AccountKind = "cliente"): Draft {
  return {
    kind,
    nombre: "",
    codigo_referido: "",
    fecha_nacimiento: "",
    email: "",
    telefono: "",
    nombre_usuario: "",
    password: "",
    confirm: "",
    direccion_residencia: "",
    direccion_trabajo: "",
    dni: "",
    experiencia: "",
    specialties: [emptySpecialty()],
    empresa: {
      razon_social: "",
      cuit: "",
      domicilio_fiscal: "",
      representante: "",
      cargo: "",
      autorizado: false,
      profesionales_matriculados: false,
    },
  };
}
export function birthDate(value:string){
 const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());if(!match)return undefined;
 const iso=match[3]+'-'+match[2]+'-'+match[1],date=new Date(iso+'T12:00:00Z');
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Argentina/Buenos_Aires'});
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso&&iso>='1900-01-01'&&iso<=today?iso:undefined;
}
export function validateStep(d: Draft, step: number): string | undefined {
  if (step === 1) {
    if(d.kind!=="empresa"&&!birthDate(d.fecha_nacimiento))return "Ingresá tu fecha de nacimiento como DD/MM/AAAA.";
    if(d.kind!=="cliente"&&d.codigo_referido.trim()&&!/^RF[A-F0-9]{16}$/.test(d.codigo_referido.trim().toUpperCase()))return "Revisá el código de invitación (RF y 16 caracteres).";
    if (
      !d.nombre.trim() ||
      !d.telefono.trim() ||
      !d.direccion_residencia.trim()
    )
      return "Completá nombre, teléfono y dirección.";
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) ||
      d.email.trim().length > 254
    )
      return "Revisá tu email.";
    if (d.nombre.trim().length > 100)
      return "El nombre admite hasta 100 caracteres.";
    if (!/^[a-z0-9_]{3,20}$/.test(d.nombre_usuario.trim().toLowerCase()))
      return "Usuario: de 3 a 20 letras minúsculas, números o guion bajo.";
    if (
      d.password.length < 7 ||
      new TextEncoder().encode(d.password).length > 72 ||
      !/[A-Za-z]/.test(d.password) ||
      !/[0-9]/.test(d.password) ||
      !/[^A-Za-z0-9]/.test(d.password)
    )
      return "Usá una contraseña de al menos 7 caracteres, con letra, número y símbolo (máximo 72 bytes).";
    if (d.password !== d.confirm) return "Las contraseñas no coinciden.";
  }
  if (step === 2 && d.kind !== "cliente") {
    if (!/^[0-9]{7,8}$/.test(d.dni.replace(/[. ]/g, "")))
      return "Ingresá un DNI válido de 7 u 8 dígitos.";
    if (!d.experiencia.trim()) return "Completá la experiencia.";
    if (
      !d.specialties.length ||
      d.specialties.length > 10 ||
      d.specialties.some((s) => !s.especialidad)
    )
      return "Elegí las especialidades o quitá las filas vacías.";
    if (
      new Set(d.specialties.map((s) => s.especialidad)).size !==
      d.specialties.length
    )
      return "No repitas especialidades.";
    if (
      d.kind === "socio" &&
      d.specialties.some(
        (s) =>
          requiresLicense(s.especialidad) &&
          (!s.matricula.trim() || !s.organismo.trim()),
      )
    )
      return "Completá matrícula y organismo de cada rubro que lo exige.";
    if (d.kind === "empresa") {
      const e = d.empresa,
        cuit = e.cuit.replace(/[\s-]/g, "");
      const check =
        (11 -
          ([5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce(
            (sum, w, i) => sum + w * Number(cuit[i]),
            0,
          ) %
            11)) %
        11;
      if (
        !/^\d{11}$/.test(cuit) ||
        /^0+$/.test(cuit) ||
        check !== Number(cuit[10])
      )
        return "Revisá el CUIT de la empresa.";
      if (
        !e.razon_social.trim() ||
        !e.domicilio_fiscal.trim() ||
        !e.representante.trim() ||
        !e.cargo.trim()
      )
        return "Completá los datos de la empresa.";
      if (!e.autorizado || !e.profesionales_matriculados)
        return "Confirmá las dos declaraciones de la empresa.";
    }
  }
  if (step === 3 && d.kind !== "cliente") {
    if (!d.dni_foto || !d.foto_perfil)
      return d.kind === "empresa"
        ? "Subí el DNI del responsable y el logo."
        : "Subí tu DNI y tu foto de perfil.";
    if (requiresArca(d) && !d.documento_fiscal)
      return "La constancia de inscripción en ARCA es obligatoria para los rubros que exigen matrícula.";
  }
}
export function registrationPayload(d: Draft) {
  for (const step of [1, 2, 3]) {
    const error = validateStep(d, step);
    if (error) throw Error(error);
  }
  const base = {
    nombre: d.nombre.trim(),
    ...(d.kind!=="empresa"?{fecha_nacimiento:birthDate(d.fecha_nacimiento)}:{}),
    email: d.email.trim().toLowerCase(),
    telefono: d.telefono.trim(),
    nombre_usuario: d.nombre_usuario.trim().toLowerCase(),
    password: d.password,
    direccion_residencia: d.direccion_residencia.trim(),
  };
  if (d.kind === "cliente") return { ...base, tipo: "cliente" };
  const file = (f: Upload) => ({ data: f.data, mime: f.mime });
  const professional = {
    ...base,
    tipo: "socio",
    ...(d.codigo_referido.trim()?{codigo_referido:d.codigo_referido.trim().toUpperCase()}:{}),
    dni: d.dni.replace(/[. ]/g, ""),
    experiencia: d.experiencia.trim(),
    direccion_trabajo: d.direccion_trabajo.trim(),
    especialidad: d.specialties.map((s) => s.especialidad).join(", "),
    dni_foto: file(d.dni_foto!),
    foto_perfil: file(d.foto_perfil!),
  };
  if (d.kind === "empresa")
    return {
      ...professional,
      empresa: { ...d.empresa, cuit: d.empresa.cuit.replace(/[\s-]/g, "") },
    };
  return {
    ...professional,
    especialidades_detalle: d.specialties.map((s) => ({
      ...s,
      matricula: requiresLicense(s.especialidad) ? s.matricula.trim() : "",
      organismo: requiresLicense(s.especialidad) ? s.organismo.trim() : "",
    })),
    ...(d.documento_fiscal
      ? { documento_fiscal: file(d.documento_fiscal) }
      : {}),
  };
}
export function validateUpload(mime: string, size: number, document = false) {
  if (
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      ...(document ? ["application/pdf"] : []),
    ].includes(mime)
  )
    throw Error(
      document
        ? "Elegí un PDF, JPG, PNG o WEBP."
        : "Elegí una imagen JPG, PNG o WEBP.",
    );
  if (size <= 0 || size > 8 * 1024 * 1024)
    throw Error("El archivo debe pesar hasta 8 MB y no estar vacío.");
}
