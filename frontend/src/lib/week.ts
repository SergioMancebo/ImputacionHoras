/**
 * Fechas de la vista semanal. Trabajan con texto ISO "AAAA-MM-DD" y aritmética
 * en UTC, así el huso horario del navegador o del servidor no mueve los días.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && toIso(toDate(value)) === value;
}

export function addDays(iso: string, days: number): string {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

/** Lunes ISO de la semana de `iso`. */
export function mondayOf(iso: string): string {
  const weekday = (toDate(iso).getUTCDay() + 6) % 7; // lunes = 0
  return addDays(iso, -weekday);
}

/** La semana que pide la URL (?semana=cualquier día), o la de hoy si no es válida. */
export function weekFromParam(param: unknown, today: string): string {
  return mondayOf(isIsoDate(param) ? param : today);
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const WEEKDAY = new Intl.DateTimeFormat("es-ES", { weekday: "long", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});
const LONG = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "lunes 14/12" */
export function dayLabel(iso: string): string {
  return `${WEEKDAY.format(toDate(iso))} ${SHORT.format(toDate(iso))}`;
}

const FULL = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

/** "14/12/2026" */
export function dateText(iso: string): string {
  return FULL.format(toDate(iso));
}

/** { name: "lunes", short: "14/12" } */
export function dayParts(iso: string): { name: string; short: string } {
  return { name: WEEKDAY.format(toDate(iso)), short: SHORT.format(toDate(iso)) };
}

/** "Semana del 14 de diciembre de 2026" */
export function weekTitle(monday: string): string {
  return `Semana del ${LONG.format(toDate(monday))}`;
}

/** Hoy (AAAA-MM-DD) en una zona horaria IANA, p. ej. "Europe/Madrid". */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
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
