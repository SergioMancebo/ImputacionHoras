import assert from "node:assert/strict";
import { test } from "node:test";

import { hoursText, parseHours } from "./hours-input.ts";

test("acepta enteros y cuartos, con coma o con punto", () => {
  for (const [text, hours] of [
    ["8", 8],
    ["2,5", 2.5],
    ["2.5", 2.5],
    ["1,25", 1.25],
    ["1.75", 1.75],
    [" 7,50 ", 7.5],
    [",5", 0.5],
    ["3,", 3],
    ["24", 24],
  ] as const) {
    assert.deepEqual(parseHours(text), { ok: true, hours }, text);
  }
});

test("vacío o cero es una celda sin horas", () => {
  for (const text of ["", "  ", "0", "0,00"]) {
    assert.deepEqual(parseHours(text), { ok: true, hours: null }, text);
  }
});

test("rechaza lo que no es múltiplo de 0,25, no es un número o pasa de 24", () => {
  for (const text of ["2,3", "0.1", "1,255"]) {
    assert.deepEqual(parseHours(text), { ok: false, error: "Usa ,25 ,50 o ,75" }, text);
  }
  for (const text of ["abc", "1,,5", "1.000,5", "-1", ",", "1e1", "2h"]) {
    assert.deepEqual(parseHours(text), { ok: false, error: "No es un número" }, text);
  }
  assert.deepEqual(parseHours("24,25"), { ok: false, error: "Máximo 24 h" });
});

test("formato con dos decimales y coma", () => {
  assert.equal(hoursText(7.5), "7,50");
  assert.equal(hoursText(0), "0,00");
});
