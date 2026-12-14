import assert from "node:assert/strict";
import { test } from "node:test";

import { dayStatus, hoursVsTarget, STATUS_TEXT, weeklyTarget } from "./jornada.ts";

test("horas frente a la jornada con dos decimales", () => {
  assert.equal(hoursVsTarget("6.5", "8.00"), "6,50 / 8,00 h");
  assert.equal(hoursVsTarget(0, 8), "0,00 / 8,00 h");
});

test("el objetivo semanal es la jornada por 5", () => {
  assert.equal(weeklyTarget("8.00"), 40);
  assert.equal(weeklyTarget("7.5"), 37.5);
});

test("estado del día frente a la jornada", () => {
  assert.equal(dayStatus("0.00", "8"), "vacio");
  assert.equal(dayStatus("6.5", "8"), "parcial");
  assert.equal(dayStatus("8.00", "8.00"), "completo");
  assert.equal(dayStatus("9", "8"), "excedido");
  assert.match(STATUS_TEXT.excedido, /Supera la jornada/);
});
