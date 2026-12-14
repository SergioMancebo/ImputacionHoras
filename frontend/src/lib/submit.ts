/** Reglas de la interfaz para enviar la semana. La última palabra la tiene el
 * backend; aquí solo se decide qué mostrar. */

import { hoursVsTarget, weeklyTarget } from "./jornada.ts";
import type { WeekStatus } from "./types.ts";

/** Se puede enviar una semana en borrador que no sea futura (la en curso, sí). */
export function canSubmit(monday: string, today: string, estado: WeekStatus): boolean {
  return estado === "draft" && monday <= today;
}

/** Texto de la confirmación: lo imputado frente al objetivo y, si se queda
 * corto, un aviso que no impide enviar. */
export function submitSummary(
  total: string | number,
  jornada: string | number,
): { text: string; warning: string | null } {
  const target = weeklyTarget(jornada);
  const [done, goal] = hoursVsTarget(total, target).replace(" h", "").split(" / ");
  const below = Number(total) < target;
  return {
    text: `Has imputado ${done} de ${goal} h.`,
    warning: below ? "⚠ Queda por debajo de tu jornada semanal." : null,
  };
}

/** "14/12/2026, 17:05" en la zona horaria de la empresa. */
export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}
