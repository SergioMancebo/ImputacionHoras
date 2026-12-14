import { dayStatus, hoursVsTarget, STATUS_TEXT, weeklyTarget } from "@/lib/jornada";
import type { Week } from "@/lib/types";
import { dayLabel } from "@/lib/week";

/** Horas de cada día y de la semana frente a la jornada. El aviso es no bloqueante
 * y va con texto e icono, no solo con color. */
export function WeekSummary({ week }: { week: Week }) {
  const target = weeklyTarget(week.jornada_diaria);
  const weekOver = Number(week.total) > target;
  return (
    <section aria-label="Resumen de la semana" className="summary">
      <ol className="days">
        {week.days.map((day, i) => {
          const weekend = i >= 5;
          const status = dayStatus(day.total, week.jornada_diaria);
          const label =
            weekend && status === "vacio" ? "Fin de semana" : STATUS_TEXT[status];
          return (
            <li
              key={day.date}
              aria-label={dayLabel(day.date)}
              className={`day ${day.supera_jornada ? "excedido" : status}`}
            >
              <span className="day-name">{dayLabel(day.date)}</span>
              <strong className="day-hours">
                {hoursVsTarget(day.total, week.jornada_diaria)}
              </strong>
              <span className="day-status">{label}</span>
            </li>
          );
        })}
      </ol>
      <p
        className={`week-total ${weekOver ? "excedido" : ""}`}
        aria-label="Total de la semana"
      >
        Total semana: <strong>{hoursVsTarget(week.total, target)}</strong>
        {weekOver && <span className="warn"> ⚠ Supera la jornada semanal</span>}
      </p>
    </section>
  );
}
