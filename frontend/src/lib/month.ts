/** Meses naturales ("AAAA-MM") para el resumen mensual. */

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH.test(value);
}

/** Mes de una fecha ISO "AAAA-MM-DD". */
export function monthOf(iso: string): string {
  return iso.slice(0, 7);
}

/** El mes que pide la URL (?mes=AAAA-MM), o el de hoy si no es válido. */
export function monthFromParam(param: unknown, today: string): string {
  return isMonth(param) ? param : monthOf(today);
}

export function addMonths(month: string, months: number): string {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + (number - 1) + months;
  const y = Math.floor(index / 12);
  return `${String(y).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

const LONG = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "Diciembre de 2026" */
export function monthTitle(month: string): string {
  const text = LONG.format(new Date(`${month}-01T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
