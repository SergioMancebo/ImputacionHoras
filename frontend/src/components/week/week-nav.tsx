"use client";

import Link from "next/link";

import { ESTADO_TEXT } from "@/lib/summary";
import { addDays, mondayOf, weekTitle } from "@/lib/week";
import type { WeekState } from "@/lib/types";

/** Título de la semana, su estado y el salto a otras. La semana va en la URL. */
export function WeekNav({
  monday,
  today,
  estado,
  wholeWeek,
  onToggleView,
}: {
  monday: string;
  today: string;
  estado: WeekState;
  wholeWeek: boolean;
  onToggleView: () => void;
}) {
  return (
    <div className="week-head">
      <h1>
        {weekTitle(monday)}{" "}
        <span className={`badge ${estado}`} role="status" aria-label="Estado de la semana">
          {ESTADO_TEXT[estado]}
        </span>
      </h1>
      <nav aria-label="Semanas" className="week-moves">
        <div className="segmented">
          <Link href={`/?semana=${addDays(monday, -7)}`} aria-label="Semana anterior">
            ← Anterior
          </Link>
          <Link href={`/?semana=${mondayOf(today)}`} aria-label="Semana actual">
            Actual
          </Link>
          <Link href={`/?semana=${addDays(monday, 7)}`} aria-label="Semana siguiente">
            Siguiente →
          </Link>
        </div>
        <form method="get" action="/" className="jump">
          <input
            type="date"
            name="semana"
            defaultValue={monday}
            required
            aria-label="Ir a la fecha"
          />
          <button type="submit" className="secondary">
            Ir
          </button>
        </form>
        <button type="button" className="secondary only-mobile" onClick={onToggleView}>
          {wholeWeek ? "Ver por día" : "Ver semana entera"}
        </button>
      </nav>
    </div>
  );
}
