/** Filtros de la pantalla de imputaciones del admin. Los mismos sirven para la
 * lista, la tabla de consumidas y las descargas, así siempre coinciden. */

import { readDate, readEstado, readId, first, type WeekEstado } from "./week-filters.ts";

export const PAGE_SIZE = 50;

export type EntryFilters = {
  desde: string;
  hasta: string;
  usuario: string | null;
  proyecto: string | null;
  tarea: string | null;
  estado: WeekEstado;
};

/** Primer y último día del mes de `today` ("AAAA-MM-DD"). */
export function monthBounds(today: string): { desde: string; hasta: string } {
  const [year, month] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = today.slice(0, 7);
  return { desde: `${prefix}-01`, hasta: `${prefix}-${String(last).padStart(2, "0")}` };
}

/** Lee la URL. Sin fechas, el mes en curso. */
export function readEntryFilters(params: Record<string, unknown>, today: string): EntryFilters {
  const month = monthBounds(today);
  return {
    desde: readDate(params.desde) ?? month.desde,
    hasta: readDate(params.hasta) ?? month.hasta,
    usuario: readId(params.usuario),
    proyecto: readId(params.proyecto),
    tarea: readId(params.tarea),
    estado: readEstado(params.estado),
  };
}

/** Página (desde 1) de la URL. */
export function readPage(params: Record<string, unknown>): number {
  const page = Number(first(params.pagina));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Parámetros de la API del backend para estos filtros. */
export function apiQuery(filters: EntryFilters): URLSearchParams {
  const query = new URLSearchParams({
    desde: filters.desde,
    hasta: filters.hasta,
    estado: filters.estado,
  });
  if (filters.usuario) query.set("user_id", filters.usuario);
  if (filters.proyecto) query.set("project_id", filters.proyecto);
  if (filters.tarea) query.set("task_id", filters.tarea);
  return query;
}

/** Parámetros de la URL de la pantalla (los mismos nombres que el formulario). */
export function screenQuery(filters: EntryFilters): URLSearchParams {
  const query = new URLSearchParams({ desde: filters.desde, hasta: filters.hasta });
  if (filters.usuario) query.set("usuario", filters.usuario);
  if (filters.proyecto) query.set("proyecto", filters.proyecto);
  if (filters.tarea) query.set("tarea", filters.tarea);
  if (filters.estado !== "all") query.set("estado", filters.estado);
  return query;
}

export function pageHref(filters: EntryFilters, page: number): string {
  const query = screenQuery(filters);
  if (page > 1) query.set("pagina", String(page));
  return `/admin/imputaciones?${query}`;
}

/** Descarga con los filtros de la pantalla. */
export function exportHref(filters: EntryFilters, formato: "csv" | "xlsx"): string {
  const query = screenQuery(filters);
  query.set("formato", formato);
  return `/admin/imputaciones/exportar?${query}`;
}

export function pageCount(count: number): number {
  return Math.max(1, Math.ceil(count / PAGE_SIZE));
}
