import Link from "next/link";
import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { apiFetch } from "@/lib/api";
import { formatHours } from "@/lib/format";
import { formatDateTime } from "@/lib/submit";
import type { SubmittedWeek, User } from "@/lib/types";
import { addDays, dayLabel } from "@/lib/week";
import { readWeekFilters, submittedWeeksPath, type WeekFilters } from "@/lib/week-filters";

import { ReopenButton } from "./reopen-button";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

function Filters({ users, filters }: { users: User[]; filters: WeekFilters }) {
  return (
    <form method="get" className="card filters" aria-label="Filtrar semanas">
      <label>
        Usuario
        <select name="usuario" defaultValue={filters.usuario ?? ""}>
          <option value="">Todos</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.nombre} ({user.email})
            </option>
          ))}
        </select>
      </label>
      <label>
        Semana (cualquier día)
        <input type="date" name="semana" defaultValue={filters.semana ?? ""} />
      </label>
      <button type="submit">Filtrar</button>
      {(filters.usuario || filters.semana) && <Link href="/admin/semanas">Quitar filtros</Link>}
    </form>
  );
}

async function SubmittedWeeks({ params }: { params: Promise<Record<string, unknown>> }) {
  const filters = readWeekFilters(await params);
  const [users, weeks] = await Promise.all([
    apiFetch<User[]>("/users"),
    apiFetch<SubmittedWeek[]>(submittedWeeksPath(filters)),
  ]);
  if (!users.ok || !weeks.ok) {
    return (
      <p role="alert" className="error">
        {!users.ok ? users.error : !weeks.ok ? weeks.error : ""}
      </p>
    );
  }
  return (
    <>
      <Filters key={`${filters.usuario}-${filters.semana}`} users={users.data} filters={filters} />
      {weeks.data.length === 0 ? (
        <p className="muted">No hay semanas enviadas con estos filtros.</p>
      ) : (
        <table className="table" aria-label="Semanas enviadas">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Semana</th>
              <th>Enviada el</th>
              <th>Horas</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {weeks.data.map((week) => (
              <tr
                key={`${week.user_id}-${week.week_start}`}
                aria-label={`${week.user_nombre}, semana del ${week.week_start}`}
              >
                <td>
                  {week.user_nombre}
                  <br />
                  <span className="muted">{week.user_email}</span>
                </td>
                <td className="capitalize">
                  {dayLabel(week.week_start)} – {dayLabel(addDays(week.week_start, 6))}
                </td>
                <td>{week.submitted_at ? formatDateTime(week.submitted_at, TIMEZONE) : "—"}</td>
                <td>{formatHours(week.total)}</td>
                <td>
                  <ReopenButton
                    userId={week.user_id}
                    userName={week.user_nombre}
                    monday={week.week_start}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function SubmittedWeeksPage({ searchParams }: PageProps<"/admin/semanas">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthedPage adminOnly>
        {() => (
          <>
            <h1>Semanas enviadas</h1>
            <p className="muted">
              Una semana enviada queda bloqueada para su dueño. Devuélvela a borrador si
              necesita corregirla.
            </p>
            <SubmittedWeeks params={searchParams} />
          </>
        )}
      </AuthedPage>
    </Suspense>
  );
}
