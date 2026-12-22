/** Filtros de las pantallas de imputaciones y de envíos del admin. Los mismos
 * sirven para las listas, las consumidas y las descargas, así siempre coinciden. */

import { isIsoDate } from "./week.ts";

export const PAGE_SIZE = 50;

export type EntryFilters = {
  desde: string;
  hasta: string;
  usuario: string | null;
  proyecto: string | null;
  capitulo: string | null;
  partida: string | null;
  estado: EstadoFiltro;
};

export type EstadoFiltro = "all" | "draft" | "submitted";

export const ESTADO_OPTIONS: { value: EstadoFiltro; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "draft", label: "Borrador" },
  { value: "submitted", label: "Enviadas" },
];

/** Pantallas que usan estos filtros y su estado por defecto. */
export const SCREENS = {
  "/admin/imputaciones": "all",
  "/admin/envios": "draft",
} as const satisfies Record<string, EstadoFiltro>;
export type Screen = keyof typeof SCREENS;

function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function readId(value: unknown): string | null {
  const id = first(value);
  return typeof id === "string" && /^\d+$/.test(id) ? id : null;
}

function readDate(value: unknown): string | null {
  const date = first(value);
  return isIsoDate(date) ? date : null;
}

function readEstado(value: unknown, fallback: EstadoFiltro): EstadoFiltro {
  const estado = first(value);
  return ESTADO_OPTIONS.find((o) => o.value === estado)?.value ?? fallback;
}

/** Primer y último día del mes de `today` ("AAAA-MM-DD"). */
export function monthBounds(today: string): { desde: string; hasta: string } {
  const [year, month] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = today.slice(0, 7);
  return { desde: `${prefix}-01`, hasta: `${prefix}-${String(last).padStart(2, "0")}` };
}

/** Lee la URL; lo que no vale se ignora. Sin fechas, el mes en curso; sin estado,
 * el que tenga la pantalla por defecto. */
export function readEntryFilters(
  params: Record<string, unknown>,
  today: string,
  screen: Screen = "/admin/imputaciones",
): EntryFilters {
  const month = monthBounds(today);
  return {
    desde: readDate(params.desde) ?? month.desde,
    hasta: readDate(params.hasta) ?? month.hasta,
    usuario: readId(params.usuario),
    proyecto: readId(params.proyecto),
    capitulo: readId(params.capitulo),
    partida: readId(params.partida),
    estado: readEstado(params.estado, SCREENS[screen]),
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
  if (filters.capitulo) query.set("chapter_id", filters.capitulo);
  if (filters.partida) query.set("partida_id", filters.partida);
  return query;
}

/** Parámetros de la URL de la pantalla (los mismos nombres que el formulario). */
export function screenQuery(filters: EntryFilters): URLSearchParams {
  const query = new URLSearchParams({ desde: filters.desde, hasta: filters.hasta });
  if (filters.usuario) query.set("usuario", filters.usuario);
  if (filters.proyecto) query.set("proyecto", filters.proyecto);
  if (filters.capitulo) query.set("capitulo", filters.capitulo);
  if (filters.partida) query.set("partida", filters.partida);
  query.set("estado", filters.estado);
  return query;
}

export function pageHref(screen: Screen, filters: EntryFilters, page: number): string {
  const query = screenQuery(filters);
  if (page > 1) query.set("pagina", String(page));
  return `${screen}?${query}`;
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
