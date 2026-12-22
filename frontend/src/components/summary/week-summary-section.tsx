import Link from "next/link";

import { apiFetch } from "@/lib/api";
import { hoursVsTarget } from "@/lib/jornada";
import { ESTADO_TEXT, hours2, summaryHref } from "@/lib/summary";
import type { WeekSummary } from "@/lib/types";
import { addDays, weekTitle } from "@/lib/week";

import { HoursTable } from "./hours-table";

export async function WeekSummarySection({ monday, mes }: { monday: string; mes: string }) {
  const result = await apiFetch<WeekSummary>(`/summaries/week/${monday}`);
  if (!result.ok) {
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    );
  }
  const week = result.data;
  const over = Number(week.total) > Number(week.objetivo);
  return (
    <section aria-label="Resumen semanal" className="card summary">
      <h2>
        {weekTitle(monday)}{" "}
        <span className={`badge ${week.estado}`} aria-label="Estado de la semana">
          {ESTADO_TEXT[week.estado]}
        </span>
      </h2>
      <nav aria-label="Semanas del resumen" className="week-links">
        <Link href={summaryHref(addDays(monday, -7), mes)}>← Semana anterior</Link>
        <Link href={summaryHref(addDays(monday, 7), mes)}>Semana siguiente →</Link>
        <Link href={`/?semana=${monday}`}>Ir a imputar esta semana</Link>
      </nav>
      <p aria-label="Total semanal" className={over ? "total-line warn" : "total-line"}>
        Total: <strong>{hoursVsTarget(week.total, week.objetivo)}</strong>
        {over && " ⚠ Supera la jornada semanal"}
      </p>
      <p className="muted">
        Enviadas: {hours2(week.total_enviado)} · En borrador: {hours2(week.total_borrador)}
      </p>
      <HoursTable projects={week.projects} label="Horas de la semana por proyecto, capítulo y partida" />
    </section>
  );
}
