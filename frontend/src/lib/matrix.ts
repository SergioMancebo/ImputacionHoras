/** Matriz semanal: de la lista de imputaciones a grupos, filas y celdas. Una celda
 * es una partida en un día y puede tener varias imputaciones. */

import { parseHours } from "./hours-input.ts";
import type { CatalogProject, PartidaRef, TimeEntry, WeekState } from "./types.ts";

export type MatrixRow = {
  key: string;
  partida: PartidaRef;
  /** Se puede añadir horas: proyecto, capítulo y partida activos. */
  active: boolean;
  entries: TimeEntry[];
};

export type MatrixGroup = {
  projectId: number;
  nombre: string;
  rows: MatrixRow[];
};

export const cellKey = (rowKey: string, date: string) => `${rowKey}|${date}`;
export const partidaRowKey = (partidaId: number) => `p${partidaId}`;

/** Orden natural de los códigos: 2 < 10 < 101 < 1001. */
export function compareCodes(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true });
}

/** Todas las partidas activas, con su proyecto y capítulo. */
export function flattenCatalog(catalog: CatalogProject[]): PartidaRef[] {
  return catalog.flatMap((project) =>
    project.chapters.flatMap((chapter) =>
      chapter.partidas.map((partida) => ({
        project_id: project.id,
        project_nombre: project.nombre,
        project_activo: true,
        chapter_id: chapter.id,
        chapter_codigo: chapter.codigo,
        chapter_descripcion: chapter.descripcion,
        chapter_activo: true,
        partida_id: partida.id,
        partida_codigo: partida.codigo,
        partida_descripcion: partida.descripcion,
        partida_activo: true,
      })),
    ),
  );
}

export const isActive = (p: PartidaRef) =>
  p.project_activo && p.chapter_activo && p.partida_activo;

/**
 * Grupos por proyecto con una fila por partida: las que tienen imputaciones y las
 * recién elegidas (`added`), que aún están vacías.
 */
export function buildGroups(entries: TimeEntry[], added: PartidaRef[]): MatrixGroup[] {
  const rows = new Map<number, MatrixRow>();
  for (const partida of [...entries, ...added]) {
    if (rows.has(partida.partida_id)) continue;
    rows.set(partida.partida_id, {
      key: partidaRowKey(partida.partida_id),
      partida,
      active: isActive(partida),
      entries: entries.filter((e) => e.partida_id === partida.partida_id),
    });
  }
  const groups = new Map<number, MatrixGroup>();
  for (const row of rows.values()) {
    const { project_id: projectId, project_nombre: nombre } = row.partida;
    const group = groups.get(projectId) ?? { projectId, nombre, rows: [] };
    group.rows.push(row);
    groups.set(projectId, group);
  }
  const result = [...groups.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  for (const group of result) {
    group.rows.sort(
      (a, b) =>
        compareCodes(a.partida.chapter_codigo, b.partida.chapter_codigo) ||
        compareCodes(a.partida.partida_codigo, b.partida.partida_codigo),
    );
  }
  return result;
}

export const isDraft = (entry: TimeEntry) => entry.status === "draft";

export function sumHours(entries: { hours: string }[]): number {
  return entries.reduce((sum, e) => sum + Number(e.hours), 0);
}

/**
 * Cómo se comporta una celda:
 * - `edit`: vacía o con una sola imputación en borrador; se escribe encima.
 * - `list`: varias imputaciones; muestra la suma y se edita en su detalle.
 * - `locked`: todo lo que hay está enviado.
 * - `off`: vacía en una partida desactivada; no admite altas.
 */
export type CellMode = "edit" | "list" | "locked" | "off";

export function cellMode(entries: TimeEntry[], active: boolean): CellMode {
  if (entries.length === 0) return active ? "edit" : "off";
  if (entries.every((e) => !isDraft(e))) return "locked";
  return entries.length === 1 ? "edit" : "list";
}

/** Horas de una celda contando lo que se está escribiendo. Si lo escrito no
 * vale, cuenta lo guardado. */
export function liveHours(entries: TimeEntry[], text: string | undefined): number {
  if (text !== undefined) {
    const parsed = parseHours(text);
    if (parsed.ok) return parsed.hours ?? 0;
  }
  return sumHours(entries);
}

/** Horas de una fila en un día, contando lo que se está escribiendo. */
export function rowHours(row: MatrixRow, date: string, texts: Record<string, string>): number {
  return liveHours(
    row.entries.filter((e) => e.date === date),
    texts[cellKey(row.key, date)],
  );
}

/** Estado de la semana según sus imputaciones; vacía, en borrador. */
export function weekState(entries: TimeEntry[]): WeekState {
  const sent = entries.filter((e) => !isDraft(e)).length;
  if (sent === 0) return "draft";
  return sent === entries.length ? "submitted" : "partial";
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Partidas que contienen todas las palabras buscadas (código, descripción,
 * capítulo o proyecto), sin distinguir tildes. Primero las que empiezan por el
 * código buscado. */
export function searchPartidas(options: PartidaRef[], query: string): PartidaRef[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const found = options.filter((p) => {
    const text = plain(
      `${p.partida_codigo} ${p.partida_descripcion} ${p.chapter_descripcion} ${p.project_nombre}`,
    );
    return words.every((word) => text.includes(word));
  });
  const starts = (p: PartidaRef) => (plain(p.partida_codigo).startsWith(words[0]) ? 0 : 1);
  return found.sort((a, b) => starts(a) - starts(b));
}
