import assert from "node:assert/strict";
import { test } from "node:test";

import { userPayload } from "./user-form.ts";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("alta: envía todos los campos, recorta espacios y acepta coma decimal", () => {
  const payload = userPayload(
    form({
      nombre: "  Ana ",
      email: " ana@example.com ",
      password: "secreto-1",
      rol: "employee",
      jornada_diaria: "7,5",
    }),
    { isNew: true },
  );
  assert.deepEqual(payload, {
    nombre: "Ana",
    email: "ana@example.com",
    password: "secreto-1",
    rol: "employee",
    jornada_diaria: "7.5",
  });
});

test("edición: convierte el estado en booleano y omite la contraseña vacía", () => {
  const payload = userPayload(
    form({ rol: "admin", jornada_diaria: "6", activo: "false", password: "" }),
    { isNew: false },
  );
  assert.deepEqual(payload, { rol: "admin", jornada_diaria: "6", activo: false });
});

test("edición: los campos deshabilitados (no enviados) no se cambian", () => {
  const payload = userPayload(form({ jornada_diaria: "8" }), { isNew: false });
  assert.deepEqual(payload, { jornada_diaria: "8" });
});
