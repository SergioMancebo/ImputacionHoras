import Link from "next/link";

import { addDays, mondayOf, weekTitle } from "@/lib/week";
import type { WeekStatus } from "@/lib/types";

/** Semana anterior / actual / siguiente y salto a una fecha. La semana va en la URL. */
export function WeekNav({
  monday,
  today,
  estado,
}: {
  monday: string;
  today: string;
  estado: WeekStatus;
}) {
  const current = mondayOf(today);
  return (
    <div className="week-nav">
      <h2>
        {weekTitle(monday)}{" "}
        <span className={`badge ${estado}`} aria-label="Estado de la semana">
          {estado === "submitted" ? "Enviada" : "Borrador"}
        </span>
      </h2>
      <nav aria-label="Semanas" className="week-links">
        <Link href={`/?semana=${addDays(monday, -7)}`}>← Semana anterior</Link>
        {monday !== current && <Link href={`/?semana=${current}`}>Semana actual</Link>}
        <Link href={`/?semana=${addDays(monday, 7)}`}>Semana siguiente →</Link>
        <form method="get" action="/" className="jump">
          <label>
            Ir a la fecha
            <input type="date" name="semana" defaultValue={monday} required />
          </label>
          <button type="submit">Ir</button>
        </form>
      </nav>
    </div>
  );
}
