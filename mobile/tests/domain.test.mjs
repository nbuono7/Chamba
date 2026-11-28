import { test } from "node:test";
import assert from "node:assert/strict";
import { canProvide, reviewNotice, ownJobs } from "../src/domain.ts";
const pending = {
  id: "1",
  nombre: "Prueba",
  email: "test@example.invalid",
  tipo: "socio",
  estado: "pendiente",
};
test("professional review permits only customer mode, with the correct account label", () => {
  assert.equal(canProvide(pending), false);
  assert.match(reviewNotice(pending), /Socio/);
  assert.match(
    reviewNotice({ ...pending, empresa: { razon_social: "Prueba SA" } }),
    /Empresa/,
  );
  assert.equal(canProvide({ ...pending, estado: "aprobado" }), true);
  for (const estado of ["rechazado", "suspendido", "baja"])
    assert.equal(canProvide({ ...pending, estado }), false);
  assert.equal(reviewNotice({ ...pending, estado: "aprobado" }), null);
});
test("customer and provider work lists never mix open opportunities with assigned work", () => {
  const jobs = [
    {
      id: "a",
      usuario_id: "1",
      profesional_id: "2",
      servicio: "Gas",
      descripcion: "",
      estado: "nuevo",
    },
    {
      id: "b",
      usuario_id: "2",
      profesional_id: "1",
      servicio: "Gas",
      descripcion: "",
      estado: "en_proceso",
    },
    {
      id: "c",
      usuario_id: "2",
      servicio: "Gas",
      descripcion: "",
      estado: "nuevo",
    },
  ];
  assert.deepEqual(
    ownJobs(jobs, pending, "cliente").map((j) => j.id),
    ["a"],
  );
  assert.deepEqual(
    ownJobs(jobs, pending, "profesional").map((j) => j.id),
    ["b"],
  );
});

import { chatOpen } from '../src/domain.ts';
test('chat only remains open during an active job before the code',()=>{
 assert.equal(chatOpen({estado:'en_proceso',chat_habilitado:true,codigo_usado:false}),true);
 for(const estado of ['completado','cancelado','nuevo'])assert.equal(chatOpen({estado,chat_habilitado:true}),false);
 assert.equal(chatOpen({estado:'en_proceso',chat_habilitado:true,codigo_usado:true}),false);
 assert.equal(chatOpen({estado:'en_proceso',chat_habilitado:false}),false);
});

test('completed conversations are readable but never writable', async()=>{
 const {chatOpen,chatReadable}=await import('../src/domain.ts');
 const completed={profesional_id:'p',revision:1,estado:'completado',chat_habilitado:false,codigo_usado:true};
 assert.equal(chatReadable(completed),true);assert.equal(chatOpen(completed),false);
 assert.equal(chatReadable({...completed,estado:'cancelado',revision:0,codigo_usado:false}),false);
});
