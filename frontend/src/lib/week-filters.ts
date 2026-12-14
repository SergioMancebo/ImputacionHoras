/** Filtros de la lista de semanas enviadas (admin): de la URL a la API. */

import { isIsoDate, mondayOf } from "./week.ts";

export type WeekFilters = { usuario: string | null; semana: string | null };

function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** Lee ?usuario=ID&semana=AAAA-MM-DD; lo que no vale se ignora. La semana se
 * lleva a su lunes. */
export function readWeekFilters(params: Record<string, unknown>): WeekFilters {
  const usuario = first(params.usuario);
  const semana = first(params.semana);
  return {
    usuario: typeof usuario === "string" && /^\d+$/.test(usuario) ? usuario : null,
    semana: isIsoDate(semana) ? mondayOf(semana) : null,
  };
}

/** Ruta de la API con los filtros aplicados. */
export function submittedWeeksPath(filters: WeekFilters): string {
  const query = new URLSearchParams();
  if (filters.usuario) query.set("user_id", filters.usuario);
  if (filters.semana) query.set("semana", filters.semana);
  const text = query.toString();
  return text ? `/admin/weeks?${text}` : "/admin/weeks";
}
