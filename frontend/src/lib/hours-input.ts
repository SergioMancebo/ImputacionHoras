/** Lo que se escribe en una celda de horas: enteros o cuartos (,25 ,50 ,75), con
 * coma o punto decimal. La última palabra la tiene el backend. */

export type ParsedHours =
  | { ok: true; hours: number | null }
  | { ok: false; error: string };

/** Vacío o 0 → null (sin horas). */
export function parseHours(text: string): ParsedHours {
  const value = text.trim().replace(",", ".");
  if (!value) return { ok: true, hours: null };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(value)) return { ok: false, error: "No es un número" };
  const hours = Number(value);
  if (hours > 24) return { ok: false, error: "Máximo 24 h" };
  if (!Number.isInteger(hours * 4)) return { ok: false, error: "Usa ,25 ,50 o ,75" };
  return { ok: true, hours: hours || null };
}

/** 7.5 → "7,50" */
export function hoursText(hours: number): string {
  return hours.toFixed(2).replace(".", ",");
}
