import assert from "node:assert/strict";
import { test } from "node:test";

import { hours2, percentText, summaryHref } from "./summary.ts";

test("horas del resumen con dos decimales en formato español", () => {
  assert.equal(hours2("7.75"), "7,75 h");
  assert.equal(hours2("0.00"), "0,00 h");
  assert.equal(hours2(1234.5), "1234,50 h");
});

test("los enlaces del resumen llevan semana y mes", () => {
  assert.equal(summaryHref("2026-12-14", "2026-11"), "/resumen?semana=2026-12-14&mes=2026-11");
});

test("porcentaje de consumo, o «—» si no hay estimación", () => {
  assert.equal(percentText("51.7"), "51,7 %");
  assert.equal(percentText("105.0"), "105,0 %");
  assert.equal(percentText(null), "—");
});
