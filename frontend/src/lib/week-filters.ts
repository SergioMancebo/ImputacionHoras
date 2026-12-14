/** Filtros de la pantalla de semanas del admin: de la URL a la API. */

import { isIsoDate } from "./week.ts";

export type WeekEstado = "all" | "draft" | "submitted";

export type WeekFilters = {
  estado: WeekEstado;
  usuario: string | null;
  desde: string | null;
  hasta: string | null;
};

export const ESTADO_OPTIONS: { value: WeekEstado; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "draft", label: "Pendientes de enviar" },
  { value: "submitted", label: "Enviadas" },
];

export function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

export function readId(value: unknown): string | null {
  const id = first(value);
  return typeof id === "string" && /^\d+$/.test(id) ? id : null;
}

export function readDate(value: unknown): string | null {
  const date = first(value);
  return isIsoDate(date) ? date : null;
}

export function readEstado(value: unknown): WeekEstado {
  const estado = first(value);
  return estado === "draft" || estado === "submitted" ? estado : "all";
}

/** Lee ?estado=&usuario=&desde=&hasta=; lo que no vale se ignora. */
export function readWeekFilters(params: Record<string, unknown>): WeekFilters {
  return {
    estado: readEstado(params.estado),
    usuario: readId(params.usuario),
    desde: readDate(params.desde),
    hasta: readDate(params.hasta),
  };
}

/** Ruta de la API con los filtros aplicados. Sin fechas, el backend toma las
 * últimas 8 semanas hasta la actual. */
export function adminWeeksPath(filters: WeekFilters): string {
  const query = new URLSearchParams({ estado: filters.estado });
  if (filters.usuario) query.set("user_id", filters.usuario);
  if (filters.desde) query.set("desde", filters.desde);
  if (filters.hasta) query.set("hasta", filters.hasta);
  return `/admin/weeks?${query}`;
}

export function hasFilters(filters: WeekFilters): boolean {
  return filters.estado !== "all" || Boolean(filters.usuario || filters.desde || filters.hasta);
}
