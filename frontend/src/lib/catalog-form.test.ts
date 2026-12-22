import assert from "node:assert/strict";
import { test } from "node:test";

import { chapterPayload, partidaPayload, projectPayload } from "./catalog-form.ts";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("proyecto: recorta espacios y convierte el estado en booleano", () => {
  assert.deepEqual(
    projectPayload(form({ nombre: " Web ", cliente_departamento: "Cliente A", activo: "false" })),
    { nombre: "Web", cliente_departamento: "Cliente A", activo: false },
  );
});

test("capítulo: código y descripción", () => {
  assert.deepEqual(chapterPayload(form({ codigo: " 28 ", descripcion: "VARIOS" })), {
    codigo: "28",
    descripcion: "VARIOS",
  });
});

test("partida: acepta coma decimal y nunca envía de qué capítulo es", () => {
  assert.deepEqual(
    partidaPayload(form({ codigo: "201", descripcion: "Zanjas", horas_estimadas: "7,5", chapter_id: "9" })),
    { codigo: "201", descripcion: "Zanjas", horas_estimadas: "7.5" },
  );
});

test("partida: sin horas quita la estimación, el 0 se envía y lo ausente no", () => {
  assert.deepEqual(partidaPayload(form({ horas_estimadas: " " })), { horas_estimadas: null });
  assert.deepEqual(partidaPayload(form({ horas_estimadas: "0" })), { horas_estimadas: "0" });
  assert.deepEqual(partidaPayload(form({ activo: "true" })), { activo: true });
});
