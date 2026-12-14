const hoursFormat = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** "160.50" → "160,5 h". Las horas llegan del backend como texto decimal. */
export function formatHours(value: string | number): string {
  return `${hoursFormat.format(Number(value))} h`;
}
