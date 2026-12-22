/** Formato de los resúmenes: horas con dos decimales y enlaces que conservan
 * la otra mitad de la pantalla (semana y mes van juntos en la URL). */

const twoDecimals = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "7.75" → "7,75 h" */
export function hours2(value: string | number): string {
  return `${twoDecimals.format(Number(value))} h`;
}

/** "/resumen?semana=…&mes=…" */
export function summaryHref(semana: string, mes: string): string {
  return `/resumen?${new URLSearchParams({ semana, mes })}`;
}

export const ESTADO_TEXT = {
  draft: "Borrador",
  partial: "Enviada en parte",
  submitted: "Enviada",
} as const;

/** "51.7" → "51,7 %"; sin estimación, "—" (no se divide por cero). */
export function percentText(value: string | null): string {
  if (value === null) return "—";
  return `${new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value))} %`;
}
