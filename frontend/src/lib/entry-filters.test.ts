import assert from "node:assert/strict";
import { test } from "node:test";

import {
  apiQuery,
  exportHref,
  monthBounds,
  pageCount,
  pageHref,
  readEntryFilters,
  readPage,
} from "./entry-filters.ts";

test("el rango por defecto es el mes en curso", () => {
  assert.deepEqual(monthBounds("2026-12-16"), { desde: "2026-12-01", hasta: "2026-12-31" });
  assert.deepEqual(monthBounds("2028-02-10"), { desde: "2028-02-01", hasta: "2028-02-29" });
  assert.deepEqual(readEntryFilters({}, "2026-11-05"), {
    desde: "2026-11-01",
    hasta: "2026-11-30",
    usuario: null,
    proyecto: null,
    tarea: null,
    estado: "all",
  });
});

test("los filtros de la URL pasan a la API con los nombres del backend", () => {
  const filters = readEntryFilters(
    { desde: "2026-12-01", hasta: "2026-12-14", usuario: "2", proyecto: "3", tarea: "9", estado: "submitted" },
    "2026-12-16",
  );
  assert.equal(
    apiQuery(filters).toString(),
    "desde=2026-12-01&hasta=2026-12-14&estado=submitted&user_id=2&project_id=3&task_id=9",
  );
  assert.equal(
    apiQuery(readEntryFilters({ usuario: "x", estado: "raro" }, "2026-12-16")).toString(),
    "desde=2026-12-01&hasta=2026-12-31&estado=all",
  );
});

test("páginas y descargas conservan los filtros de la pantalla", () => {
  const filters = readEntryFilters({ desde: "2026-12-01", hasta: "2026-12-14", usuario: "2" }, "2026-12-16");
  assert.equal(pageHref(filters, 1), "/admin/imputaciones?desde=2026-12-01&hasta=2026-12-14&usuario=2");
  assert.equal(
    pageHref(filters, 3),
    "/admin/imputaciones?desde=2026-12-01&hasta=2026-12-14&usuario=2&pagina=3",
  );
  assert.equal(
    exportHref(filters, "xlsx"),
    "/admin/imputaciones/exportar?desde=2026-12-01&hasta=2026-12-14&usuario=2&formato=xlsx",
  );
});

test("número de página", () => {
  assert.equal(readPage({ pagina: "3" }), 3);
  assert.equal(readPage({ pagina: "0" }), 1);
  assert.equal(readPage({ pagina: "x" }), 1);
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(50), 1);
  assert.equal(pageCount(51), 2);
});
