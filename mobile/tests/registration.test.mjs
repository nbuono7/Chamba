import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyDraft,
  registrationPayload,
  requiresArca,
  validateStep,
  validateUpload,
} from "../src/registration/model.ts";
function fixture(kind = "cliente") {
  return {
    ...emptyDraft(kind),
    nombre: "Cuenta de prueba",
    fecha_nacimiento: "01/01/2000",
    email: " TEST@example.com ",
    telefono: "1112345678",
    nombre_usuario: "usuario_prueba",
    password: "Prueba123!",
    confirm: "Prueba123!",
    direccion_residencia: "Calle 123, Buenos Aires",
    dni: "12345678",
    experiencia: "5 años",
    specialties: [
      {
        especialidad: "Limpieza",
        matricula: "dato viejo",
        organismo: "dato viejo",
      },
    ],
    dni_foto: { data: "test", mime: "image/jpeg", name: "dni.jpg" },
    foto_perfil: { data: "test", mime: "image/jpeg", name: "perfil.jpg" },
  };
}
test("customer payload cannot leak professional/company fields or password confirmation", () => {
  const d = fixture();
  d.empresa.razon_social = "Dato viejo";
  d.documento_fiscal = {
    data: "private",
    mime: "application/pdf",
    name: "arca.pdf",
  };
  const p = registrationPayload(d);
  assert.equal(p.email, "test@example.com");
  assert.equal(p.tipo, "cliente");
  for (const key of [
    "empresa",
    "dni",
    "especialidades_detalle",
    "dni_foto",
    "foto_perfil",
    "documento_fiscal",
    "confirm",
  ])
    assert.equal(key in p, false, key);
});
test("ARCA required if any specialty needs a license, including additional specialties", () => {
  const d = fixture("socio");
  assert.equal(requiresArca(d), false);
  for (const especialidad of ["Plomería", "Gas", "Electricidad"]) {
    d.specialties = [
      { especialidad: "Limpieza", matricula: "", organismo: "" },
      { especialidad, matricula: "123", organismo: "Colegio" },
    ];
    assert.equal(requiresArca(d), true);
    assert.match(validateStep(d, 3), /ARCA/);
    assert.throws(() => registrationPayload(d), /ARCA/);
  }
  d.documento_fiscal = {
    data: "test",
    mime: "application/pdf",
    name: "arca.pdf",
  };
  const p = registrationPayload(d);
  assert.equal(p.especialidades_detalle.length, 2);
  assert.ok(p.documento_fiscal);
  assert.equal(p.especialidades_detalle[0].matricula, "");
  d.specialties[1].organismo = "";
  assert.match(validateStep(d, 2), /organismo/);
});
test("company is registered as provider with company data and no individual license or ARCA payload", () => {
  const d = fixture("empresa");
  d.specialties = [
    { especialidad: "Gas", matricula: "stale", organismo: "stale" },
  ];
  d.empresa = {
    razon_social: "Empresa ejemplo",
    cuit: "30-12345678-1",
    domicilio_fiscal: "Calle 123",
    representante: "Responsable",
    cargo: "Administrador",
    autorizado: true,
    profesionales_matriculados: true,
  };
  // Calculate a syntactically valid test CUIT; no account is submitted.
  const prefix = "3012345678";
  const digit =
    (11 -
      ([5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce(
        (n, w, i) => n + w * Number(prefix[i]),
        0,
      ) %
        11)) %
    11;
  d.empresa.cuit = prefix + digit;
  assert.equal(requiresArca(d), false);
  const p = registrationPayload(d);
  assert.equal(p.tipo, "socio");
  assert.equal(p.empresa.profesionales_matriculados, true);
  for (const key of [
    "especialidades_detalle",
    "matricula",
    "matricula_organismo",
    "documento_fiscal",
  ])
    assert.equal(key in p, false, key);
  d.empresa.autorizado = false;
  assert.match(validateStep(d, 2), /declaraciones/);
  d.empresa.autorizado = true;
  d.empresa.profesionales_matriculados = false;
  assert.match(validateStep(d, 2), /declaraciones/);
  d.empresa.profesionales_matriculados = true;
  d.empresa.cuit = "00000000000";
  assert.match(validateStep(d, 2), /CUIT/);
});
test("specialties cannot be empty, duplicate or exceed ten", () => {
  const d = fixture("socio");
  d.specialties = [];
  assert.ok(validateStep(d, 2));
  d.specialties = [
    { especialidad: "Limpieza", matricula: "", organismo: "" },
    { especialidad: "Limpieza", matricula: "", organismo: "" },
  ];
  assert.match(validateStep(d, 2), /repitas/);
  d.specialties = Array.from({ length: 11 }, (_, i) => ({
    especialidad: `Rubro${i}`,
    matricula: "",
    organismo: "",
  }));
  assert.ok(validateStep(d, 2));
});
test("credentials reject invalid username, mismatched and oversized passwords", () => {
  const d = fixture();
  assert.equal(validateStep(d, 1), undefined);
  d.nombre_usuario = "invalid user";
  assert.match(validateStep(d, 1), /Usuario/);
  d.nombre_usuario = "valid_user";
  d.confirm = "other";
  assert.match(validateStep(d, 1), /coinciden/);
  d.password = "é".repeat(40) + "Ab1!";
  d.confirm = d.password;
  assert.match(validateStep(d, 1), /72 bytes/);
});
test("required photos and upload types/sizes are enforced", () => {
  const d = fixture("socio");
  d.dni_foto = undefined;
  assert.ok(validateStep(d, 3));
  assert.throws(() => validateUpload("application/pdf", 100), /imagen/);
  assert.doesNotThrow(() => validateUpload("application/pdf", 100, true));
  assert.throws(
    () => validateUpload("image/jpeg", 8 * 1024 * 1024 + 1),
    /8 MB/,
  );
  assert.throws(() => validateUpload("image/jpeg", 0), /vacío/);
  assert.throws(() => validateUpload("text/html", 100, true), /PDF/);
});
test('referral code belongs only to professional signup and is normalized',()=>{
 const professional=fixture('socio');professional.codigo_referido=' rf1234567890abcdef ';assert.equal(registrationPayload(professional).codigo_referido,'RF1234567890ABCDEF');
 professional.codigo_referido='AA123';assert.match(validateStep(professional,1),/invitación/);
 const client=fixture();client.codigo_referido='RF1234567890ABCDEF';assert.equal(registrationPayload(client).codigo_referido,undefined);
});
test('personal birth date is validated and sent as ISO while companies omit it',()=>{
 const d=fixture();for(const value of ['','31/02/2000','29/02/2001','01/01/2999']){d.fecha_nacimiento=value;assert.match(validateStep(d,1),/nacimiento/);}d.fecha_nacimiento='29/02/2000';assert.equal(registrationPayload(d).fecha_nacimiento,'2000-02-29');
 const e=fixture('empresa');e.fecha_nacimiento='bad';e.empresa={razon_social:'Prueba SA',cuit:'30123456781',domicilio_fiscal:'Calle',representante:'Persona',cargo:'Titular',autorizado:true,profesionales_matriculados:true};assert.equal(registrationPayload(e).fecha_nacimiento,undefined);
});
