import Link from "next/link";

import { apiFetch } from "@/lib/api";
import { addMonths, monthTitle } from "@/lib/month";
import { ESTADO_TEXT, hours2, summaryHref } from "@/lib/summary";
import type { MonthSummary } from "@/lib/types";
import { addDays, dayLabel } from "@/lib/week";

import { HoursTable } from "./hours-table";

export async function MonthSummarySection({ mes, semana }: { mes: string; semana: string }) {
  const result = await apiFetch<MonthSummary>(`/summaries/month/${mes}`);
  if (!result.ok) {
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    );
  }
  const month = result.data;
  return (
    <section aria-label="Resumen mensual" className="card summary">
      <h2>{monthTitle(mes)}</h2>
      <nav aria-label="Meses del resumen" className="week-links">
        <Link href={summaryHref(semana, addMonths(mes, -1))}>← Mes anterior</Link>
        <Link href={summaryHref(semana, addMonths(mes, 1))}>Mes siguiente →</Link>
      </nav>
      <p aria-label="Total mensual" className="total-line">
        Total del mes: <strong>{hours2(month.total)}</strong>
      </p>
      <p className="muted">
        Enviadas: {hours2(month.total_enviado)} · En borrador:{" "}
        {hours2(month.total_borrador)}
      </p>
      <div className="table-scroll">
        <table className="table" aria-label="Semanas del mes">
          <thead>
            <tr>
              <th>Semana</th>
              <th>Estado</th>
              <th className="num">Horas en el mes</th>
            </tr>
          </thead>
          <tbody>
            {month.weeks.map((week) => (
              <tr key={week.week_start}>
                <td className="capitalize">
                  {dayLabel(week.week_start)} – {dayLabel(addDays(week.week_start, 6))}
                </td>
                <td>
                  <span className={`badge ${week.estado}`}>{ESTADO_TEXT[week.estado]}</span>
                </td>
                <td className="num">{hours2(week.hours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Por proyecto, capítulo y partida</h3>
      <HoursTable projects={month.projects} label="Horas del mes por proyecto, capítulo y partida" />
    </section>
  );
}
