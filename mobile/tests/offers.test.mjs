import test from "node:test";
import assert from "node:assert/strict";
import { parsePrice, feeQuote, offerActions } from "../src/offers/model.ts";
const config = { comision_pct: 18, piso_comision: 1000, precio_minimo: 1001 };
const offer = {
  id: "offer",
  pedido_id: "job",
  socio_id: "provider",
  estado: "negociando",
  ultima_oferta_de: "cliente",
};
const job = { usuario_id: "customer", estado: "nuevo" };
const provider = { id: "provider", tipo: "socio", estado: "aprobado" };
test("prices accept Argentine thousands but reject decimals, negatives and unsafe numbers", () => {
  assert.equal(parsePrice("15.000", config), 15000);
  assert.equal(parsePrice(" 15000 ", config), 15000);
  for (const value of [
    "1000",
    "15,00",
    "15.00",
    "-2000",
    "1e5",
    "Infinity",
    "9007199254740992",
    "",
  ])
    assert.throws(() => parsePrice(value, config));
  assert.equal(parsePrice("1001", config), 1001);
  assert.throws(() => parsePrice("1500", { ...config, precio_minimo: 2001 }));
});
test("quote uses current server percentage and minimum", () => {
  assert.deepEqual(feeQuote(15000, config), { comision: 2700, neto: 12300 });
  assert.deepEqual(feeQuote(1001, config), { comision: 1000, neto: 1 });
  assert.deepEqual(feeQuote(20000, { ...config, comision_pct: 10 }), {
    comision: 2000,
    neto: 18000,
  });
});
test("only approved offer owner can agree as provider", () => {
  assert.deepEqual(offerActions(offer, job, provider), {
    counter: true,
    agree: true,
    checkout: false,
  });
  for (const user of [
    { ...provider, estado: "pendiente" },
    { ...provider, id: "stranger" },
    { ...provider, tipo: "cliente" },
  ])
    assert.deepEqual(offerActions(offer, job, user), {
      counter: false,
      agree: false,
      checkout: false,
    });
});
test("customer mode remains available to a pending provider on their own request", () => {
  const user = { id: "customer", tipo: "socio", estado: "pendiente" };
  assert.deepEqual(offerActions(offer, job, user), {
    counter: true,
    agree: false,
    checkout: false,
  });
  assert.deepEqual(
    offerActions({ ...offer, ultima_oferta_de: "socio" }, job, user),
    { counter: true, agree: false, checkout: true },
  );
});
test("closed jobs and rejected/accepted offers cannot be negotiated", () => {
  for (const estado of ["en_proceso", "completado", "cancelado"])
    assert.deepEqual(offerActions(offer, { ...job, estado }, provider), {
      counter: false,
      agree: false,
      checkout: false,
    });
  for (const estado of ["rechazada", "aceptada"])
    assert.deepEqual(offerActions({ ...offer, estado }, job, provider), {
      counter: false,
      agree: false,
      checkout: false,
    });
});
