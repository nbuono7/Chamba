import test from "node:test";
import assert from "node:assert/strict";
import {
  eligibleFavorites,
  requestPayload,
  locationPayload,
} from "../src/requests/model.ts";
const locations = [
  { id: "owned-location", etiqueta: "Casa", direccion: "Calle 123" },
];
const relations = [
  {
    tipo: "favorito",
    socio_id: "plumber",
    socio: { nombre: "Ejemplo", especialidad: "Gas, Plomería" },
  },
  {
    tipo: "bloqueado",
    socio_id: "blocked",
    socio: { nombre: "Otro", especialidad: "Plomería" },
  },
  {
    tipo: "favorito",
    socio_id: "cleaner",
    socio: { nombre: "Limpieza", especialidad: "Limpieza" },
  },
  { tipo: "favorito", socio_id: "deleted", socio: null },
];
const draft = () => ({
  servicio: "Plomería",
  descripcion: "  Pierde agua la canilla.  ",
  ubicacion_id: "owned-location",
  urgencia: "Media",
  socio_preferido_id: "",
});
test("general request sends only client-entered request fields, with no payment or ownership overrides", () => {
  const p = requestPayload(
    { ...draft(), usuario_id: "attacker", precio_cliente: 1, estado: "pagado" },
    locations,
    relations,
  );
  assert.deepEqual(p, {
    servicio: "Plomería",
    descripcion: "Pierde agua la canilla.",
    ubicacion_id: "owned-location",
    urgencia: "Media",
  });
});
test("favorites are restricted to the selected specialty and exclude blocked or deleted users", () => {
  assert.deepEqual(
    eligibleFavorites(relations, "Plomería").map((r) => r.socio_id),
    ["plumber"],
  );
  assert.equal(
    requestPayload(
      { ...draft(), socio_preferido_id: "plumber" },
      locations,
      relations,
    ).socio_preferido_id,
    "plumber",
  );
  for (const id of ["blocked", "deleted", "cleaner", "unknown"])
    assert.throws(
      () =>
        requestPayload(
          { ...draft(), socio_preferido_id: id },
          locations,
          relations,
        ),
      /favorito/,
    );
});
test("unknown addresses, empty or oversized descriptions and invalid urgency are rejected", () => {
  assert.throws(
    () =>
      requestPayload(
        { ...draft(), ubicacion_id: "other-user" },
        locations,
        relations,
      ),
    /dirección/,
  );
  for (const descripcion of ["   ", "x".repeat(6001)])
    assert.throws(
      () => requestPayload({ ...draft(), descripcion }, locations, relations),
      /6.000/,
    );
  assert.throws(
    () =>
      requestPayload({ ...draft(), urgencia: "invalid" }, locations, relations),
    /urgencia/,
  );
  assert.throws(
    () => requestPayload({ ...draft(), servicio: "" }, locations, relations),
    /especialidad/,
  );
});
test("new address payload leaves identity and coordinates to the server", () => {
  assert.deepEqual(
    locationPayload(" Casa ", " Calle 123 ", " 2 B ", " Timbre "),
    {
      etiqueta: "Casa",
      direccion: "Calle 123",
      piso_depto: "2 B",
      referencias: "Timbre",
      tipo: "otra",
    },
  );
  assert.throws(() => locationPayload("", "Calle", "", ""), /nombre/);
  assert.throws(() => locationPayload("Casa", "  ", "", ""), /dirección/);
});
