import assert from "node:assert/strict";
import { test } from "node:test";

import { readWeekFilters, submittedWeeksPath } from "./week-filters.ts";

test("los filtros válidos se leen y la semana se lleva a su lunes", () => {
  assert.deepEqual(readWeekFilters({ usuario: "7", semana: "2026-12-16" }), {
    usuario: "7",
    semana: "2026-12-14",
  });
  assert.deepEqual(readWeekFilters({ usuario: ["3", "4"] }), { usuario: "3", semana: null });
});

test("los filtros que no valen se ignoran", () => {
  assert.deepEqual(readWeekFilters({ usuario: "", semana: "" }), { usuario: null, semana: null });
  assert.deepEqual(readWeekFilters({ usuario: "1;drop", semana: "2026-02-30" }), {
    usuario: null,
    semana: null,
  });
});

test("la ruta de la API solo lleva los filtros que hay", () => {
  assert.equal(submittedWeeksPath({ usuario: null, semana: null }), "/admin/weeks");
  assert.equal(
    submittedWeeksPath({ usuario: "7", semana: "2026-12-14" }),
    "/admin/weeks?user_id=7&semana=2026-12-14",
  );
  assert.equal(submittedWeeksPath({ usuario: null, semana: "2026-12-14" }), "/admin/weeks?semana=2026-12-14");
});
