/** Indicadores de jornada: horas imputadas frente a la jornada del usuario. */

const twoDecimals = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "6,50 / 8,00 h" */
export function hoursVsTarget(done: string | number, target: string | number): string {
  return `${twoDecimals.format(Number(done))} / ${twoDecimals.format(Number(target))} h`;
}

/** Objetivo semanal: la jornada diaria × 5 días laborables. */
export function weeklyTarget(jornada: string | number): number {
  return Number(jornada) * 5;
}

export type DayStatus = "vacio" | "parcial" | "completo" | "excedido";

export function dayStatus(done: string | number, target: string | number): DayStatus {
  const hours = Number(done);
  const goal = Number(target);
  if (hours === 0) return "vacio";
  if (hours < goal) return "parcial";
  return hours === goal ? "completo" : "excedido";
}

/** Texto que acompaña al color, para no depender solo de él. */
export const STATUS_TEXT: Record<DayStatus, string> = {
  vacio: "Sin horas",
  parcial: "Incompleto",
  completo: "Completo",
  excedido: "⚠ Supera la jornada",
};
