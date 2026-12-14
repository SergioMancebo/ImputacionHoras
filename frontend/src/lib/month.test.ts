import assert from "node:assert/strict";
import { test } from "node:test";

import { addMonths, isMonth, monthFromParam, monthOf, monthTitle } from "./month.ts";

test("un mes válido es AAAA-MM", () => {
  assert.equal(isMonth("2026-12"), true);
  assert.equal(isMonth("2026-13"), false);
  assert.equal(isMonth("2026-1"), false);
  assert.equal(isMonth("2026-12-01"), false);
  assert.equal(isMonth(["2026-12"]), false);
});

test("el mes de la URL, o el de hoy si no vale", () => {
  assert.equal(monthOf("2026-12-16"), "2026-12");
  assert.equal(monthFromParam("2025-02", "2026-12-16"), "2025-02");
  assert.equal(monthFromParam("febrero", "2026-12-16"), "2026-12");
  assert.equal(monthFromParam(undefined, "2026-01-01"), "2026-01");
});

test("sumar y restar meses cruza de año", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2026-06", -18), "2024-12");
  assert.equal(addMonths("2026-06", 0), "2026-06");
});

test("título del mes en español", () => {
  assert.equal(monthTitle("2026-12"), "Diciembre de 2026");
  assert.equal(monthTitle("2025-01"), "Enero de 2025");
});
