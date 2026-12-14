import assert from "node:assert/strict";
import { test } from "node:test";

import { adminWeeksPath, hasFilters, readWeekFilters } from "./week-filters.ts";

test("los filtros válidos de semanas se leen de la URL", () => {
  assert.deepEqual(
    readWeekFilters({ estado: "draft", usuario: "7", desde: "2026-11-02", hasta: "2026-12-16" }),
    { estado: "draft", usuario: "7", desde: "2026-11-02", hasta: "2026-12-16" },
  );
  assert.deepEqual(readWeekFilters({ usuario: ["3", "4"], estado: ["submitted"] }), {
    estado: "submitted",
    usuario: "3",
    desde: null,
    hasta: null,
  });
});

test("lo que no vale se ignora y el estado por defecto es «todas»", () => {
  assert.deepEqual(
    readWeekFilters({ estado: "pendiente", usuario: "1;drop", desde: "2026-02-30", hasta: "" }),
    { estado: "all", usuario: null, desde: null, hasta: null },
  );
});

test("la ruta de la API lleva solo los filtros que hay", () => {
  const none = readWeekFilters({});
  assert.equal(adminWeeksPath(none), "/admin/weeks?estado=all");
  assert.equal(hasFilters(none), false);
  const some = readWeekFilters({ estado: "draft", usuario: "7", desde: "2026-12-01" });
  assert.equal(adminWeeksPath(some), "/admin/weeks?estado=draft&user_id=7&desde=2026-12-01");
  assert.equal(hasFilters(some), true);
});
