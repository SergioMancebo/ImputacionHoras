import { hoursText } from "@/lib/hours-input";
import { dayStatus, weeklyTarget } from "@/lib/jornada";
import { dayLabel, dayParts } from "@/lib/week";

const LETTERS = ["L", "M", "X", "J", "V", "S", "D"];

/** Icono, texto y color de un día frente a la jornada: nunca solo el color. */
export function dayInfo(total: number, jornada: number, weekend: boolean, future: boolean) {
  const status = dayStatus(total, jornada);
  if (status === "excedido") return { status, icon: "⚠", text: "Supera la jornada" };
  if (status === "completo") return { status, icon: "✓", text: "Completo" };
  if (status === "parcial" && !weekend) return { status, icon: "◐", text: "Incompleto" };
  if (weekend) return { status: "vacio", icon: "–", text: "Fin de semana" };
  return { status, icon: "○", text: future ? "Próximo" : "Sin horas" };
}

const width = (done: number, goal: number) => `${Math.min(100, (done / goal) * 100)}%`;

/** Horas de cada día y de la semana. En móvil, además, eligen el día que se ve. */
export function DayPills({
  days,
  totals,
  jornada,
  today,
  active,
  onPick,
}: {
  days: string[];
  totals: number[];
  jornada: number;
  today: string;
  active: number;
  onPick: (day: number) => void;
}) {
  const goal = weeklyTarget(jornada);
  const total = totals.reduce((a, b) => a + b, 0);
  const missing = goal - total;
  return (
    <section aria-label="Resumen de la semana" className="pills">
      {days.map((date, i) => {
        const { name, short } = dayParts(date);
        const info = dayInfo(totals[i], jornada, i > 4, date > today);
        const classes = ["pill", info.status, date === today && "today", i === active && "active"];
        return (
          <button
            key={date}
            type="button"
            className={classes.filter(Boolean).join(" ")}
            aria-pressed={i === active}
            aria-label={`${dayLabel(date)}: ${hoursText(totals[i])} de ${hoursText(jornada)} h. ${info.text}`}
            onClick={() => onPick(i)}
          >
            <span className="pill-day">
              <span className="only-desktop capitalize">{name}</span>
              <span className="only-desktop">{short}</span>
              <b className="only-mobile">{LETTERS[i]}</b>
            </span>
            <span className="pill-hours">
              <strong>{hoursText(totals[i])}</strong>
              <small className="only-desktop"> / {hoursText(jornada)} h</small>
            </span>
            <span className="bar">
              <span style={{ width: width(totals[i], jornada) }} />
            </span>
            <span className="pill-status">
              {info.icon}
              <span className="only-desktop"> {info.text}</span>
            </span>
          </button>
        );
      })}
      <div className="pill week-pill" role="group" aria-label="Total de la semana">
        <span className="pill-day">Total de la semana</span>
        <span className="pill-hours">
          <strong>{hoursText(total)}</strong>
          <small> / {hoursText(goal)} h</small>
        </span>
        <span className="bar only-desktop">
          <span style={{ width: width(total, goal) }} />
        </span>
        <span className="pill-status">
          {missing > 0
            ? `◐ Faltan ${hoursText(missing)} h`
            : missing < 0
              ? `⚠ ${hoursText(-missing)} h de más`
              : "✓ Completa"}
        </span>
      </div>
    </section>
  );
}
