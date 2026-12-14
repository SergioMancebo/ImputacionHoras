import assert from "node:assert/strict";
import { test } from "node:test";

import { projectPayload, taskPayload } from "./catalog-form.ts";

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

test("tarea: acepta coma decimal y nunca envía project_id", () => {
  assert.deepEqual(
    taskPayload(form({ nombre: "Diseño", horas_estimadas: "7,5", project_id: "9" })),
    { nombre: "Diseño", horas_estimadas: "7.5" },
  );
});

test("tarea: los campos vacíos no se envían y el 0 sí", () => {
  assert.deepEqual(taskPayload(form({ nombre: "", horas_estimadas: "0" })), {
    horas_estimadas: "0",
  });
  assert.deepEqual(taskPayload(form({ activo: "true" })), { activo: true });
});
