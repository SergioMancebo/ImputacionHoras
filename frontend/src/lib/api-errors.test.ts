import assert from "node:assert/strict";
import { test } from "node:test";

import { errorMessage } from "./api-errors.ts";

test("un detail de texto se muestra tal cual", () => {
  assert.equal(errorMessage("Usuario desactivado"), "Usuario desactivado");
});

test("los errores de validación nombran los campos en español, sin repetir", () => {
  const detail = [
    { loc: ["body", "email"], msg: "x" },
    { loc: ["body", "jornada_diaria"], msg: "y" },
    { loc: ["body", "email"], msg: "z" },
  ];
  assert.equal(errorMessage(detail), "Revisa estos campos: Email, Jornada");
});

test("sin detail se usa el mensaje por defecto", () => {
  assert.equal(errorMessage(null), "Algo ha fallado");
  assert.equal(errorMessage([], "Otro"), "Otro");
});
