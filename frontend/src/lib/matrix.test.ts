import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildGroups,
  cellMode,
  flattenCatalog,
  liveHours,
  searchPartidas,
  weekState,
} from "./matrix.ts";
import type { CatalogProject, PartidaRef, TimeEntry } from "./types.ts";

const catalog: CatalogProject[] = [
  {
    id: 1,
    nombre: "Obra",
    cliente_departamento: "X",
    chapters: [
      {
        id: 10,
        codigo: "2",
        descripcion: "ALBAÑILERÍA",
        partidas: [{ id: 100, codigo: "201", descripcion: "Tabique de cartón yeso" }],
      },
      {
        id: 11,
        codigo: "10",
        descripcion: "ELÉCTRICA",
        partidas: [
          { id: 101, codigo: "1001", descripcion: "Cuadro 201 A" },
          { id: 102, codigo: "1010", descripcion: "Línea" },
        ],
      },
    ],
  },
  {
    id: 2,
    nombre: "Interno",
    cliente_departamento: "Y",
    chapters: [
      {
        id: 20,
        codigo: "00",
        descripcion: "General",
        partidas: [{ id: 200, codigo: "01", descripcion: "Reuniones" }],
      },
    ],
  },
];
const options = flattenCatalog(catalog);
const partida = (id: number) => options.find((p) => p.partida_id === id) as PartidaRef;

let nextId = 1;
function entry(partidaId: number, hours: string, extra: Partial<TimeEntry> = {}): TimeEntry {
  return {
    ...partida(partidaId),
    id: nextId++,
    date: "2026-12-14",
    hours,
    description: "",
    created_at: "",
    status: "draft",
    submitted_at: null,
    ...extra,
  };
}

test("agrupa por proyecto y ordena por código de capítulo y partida", () => {
  const entries = [entry(102, "1"), entry(200, "2"), entry(102, "3"), entry(100, "1")];
  const groups = buildGroups(entries, [partida(101), partida(100)]);

  assert.deepEqual(
    groups.map((g) => [g.nombre, g.rows.map((r) => [r.partida.partida_codigo, r.entries.length])]),
    [
      ["Interno", [["01", 1]]],
      // El capítulo 2 va antes que el 10, y la partida elegida pero vacía también sale.
      ["Obra", [["201", 1], ["1001", 0], ["1010", 2]]],
    ],
  );
});

test("modo de la celda según lo que contiene", () => {
  const sent = { status: "submitted" } as const;
  assert.equal(cellMode([], true), "edit");
  assert.equal(cellMode([], false), "off");
  assert.equal(cellMode([entry(100, "1")], false), "edit");
  assert.equal(cellMode([entry(100, "1", sent)], true), "locked");
  assert.equal(cellMode([entry(100, "1"), entry(100, "2")], true), "list");
  assert.equal(cellMode([entry(100, "1", sent), entry(100, "2")], true), "list");
  assert.equal(cellMode([entry(100, "1", sent), entry(100, "2", sent)], true), "locked");
});

test("los totales cuentan lo que se está escribiendo, salvo si no vale", () => {
  const entries = [entry(100, "2.50"), entry(100, "1.00")];
  assert.equal(liveHours(entries, undefined), 3.5);
  assert.equal(liveHours([entries[0]], "4,25"), 4.25);
  assert.equal(liveHours([entries[0]], ""), 0);
  assert.equal(liveHours([entries[0]], "4,3"), 2.5);
});

test("estado de la semana", () => {
  const sent = entry(100, "1", { status: "submitted" });
  assert.equal(weekState([]), "draft");
  assert.equal(weekState([entry(100, "1")]), "draft");
  assert.equal(weekState([entry(100, "1"), sent]), "partial");
  assert.equal(weekState([sent]), "submitted");
});

test("busca por código, descripción, capítulo o proyecto, sin tildes", () => {
  const codes = (query: string) => searchPartidas(options, query).map((p) => p.partida_codigo);
  assert.equal(codes("").length, 4);
  assert.deepEqual(codes("carton"), ["201"]);
  assert.deepEqual(codes("electrica linea"), ["1010"]);
  assert.deepEqual(codes("interno"), ["01"]);
  // Primero la que tiene ese código; después la que lo menciona.
  assert.deepEqual(codes("201"), ["201", "1001"]);
  assert.deepEqual(codes("nada"), []);
});
