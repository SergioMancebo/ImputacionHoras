import Link from "next/link";
import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { apiFetch } from "@/lib/api";
import { hoursVsTarget } from "@/lib/jornada";
import { formatDateTime } from "@/lib/submit";
import { ESTADO_TEXT } from "@/lib/summary";
import type { AdminWeek, User } from "@/lib/types";
import { addDays, dayLabel } from "@/lib/week";
import {
  ESTADO_OPTIONS,
  adminWeeksPath,
  hasFilters,
  readWeekFilters,
  type WeekFilters,
} from "@/lib/week-filters";

import { WeekAction } from "./week-action";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

function Filters({ users, filters }: { users: User[]; filters: WeekFilters }) {
  return (
    <form method="get" className="card filters" aria-label="Filtrar semanas">
      <label>
        Estado
        <select name="estado" defaultValue={filters.estado}>
          {ESTADO_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Usuario
        <select name="usuario" defaultValue={filters.usuario ?? ""}>
          <option value="">Todos</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.nombre} ({user.email}){!user.activo && " — desactivado"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Desde (semana)
        <input type="date" name="desde" defaultValue={filters.desde ?? ""} />
      </label>
      <label>
        Hasta (semana)
        <input type="date" name="hasta" defaultValue={filters.hasta ?? ""} />
      </label>
      <button type="submit">Filtrar</button>
      {hasFilters(filters) && <Link href="/admin/semanas">Quitar filtros</Link>}
    </form>
  );
}

function SentBy({ week }: { week: AdminWeek }) {
  if (week.estado !== "submitted") return <span className="muted">Pendiente</span>;
  const byAdmin = week.submitted_by_id !== null && week.submitted_by_id !== week.user_id;
  return (
    <>
      {week.submitted_at ? formatDateTime(week.submitted_at, TIMEZONE) : "—"}
      {byAdmin && (
        <>
          <br />
          <span className="muted">Por {week.submitted_by_nombre} (admin)</span>
        </>
      )}
    </>
  );
}

async function Weeks({ params }: { params: Promise<Record<string, unknown>> }) {
  const filters = readWeekFilters(await params);
  const [users, weeks] = await Promise.all([
    apiFetch<User[]>("/users"),
    apiFetch<AdminWeek[]>(adminWeeksPath(filters)),
  ]);
  if (!users.ok || !weeks.ok) {
    return (
      <p role="alert" className="error">
        {!users.ok ? users.error : !weeks.ok ? weeks.error : ""}
      </p>
    );
  }
  const pending = weeks.data.filter((w) => w.estado === "draft");
  return (
    <>
      <Filters key={JSON.stringify(filters)} users={users.data} filters={filters} />
      <p aria-label="Resumen de la lista">
        {weeks.data.length} semanas · {pending.length} pendientes de enviar
      </p>
      {weeks.data.length === 0 ? (
        <p className="muted">No hay semanas con estos filtros.</p>
      ) : (
        <div className="table-scroll">
          <table className="table" aria-label="Semanas del equipo">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Semana</th>
                <th>Estado</th>
                <th className="num">Horas / jornada</th>
                <th>Enviada</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {weeks.data.map((week) => {
                const below = Number(week.total) < Number(week.objetivo);
                return (
                  <tr
                    key={`${week.user_id}-${week.week_start}`}
                    aria-label={`${week.user_nombre}, semana del ${week.week_start}`}
                  >
                    <td>
                      {week.user_nombre}
                      {!week.user_activo && <span className="badge inactive-tag">desactivado</span>}
                      <br />
                      <span className="muted">{week.user_email}</span>
                    </td>
                    <td className="capitalize">
                      {dayLabel(week.week_start)} – {dayLabel(addDays(week.week_start, 6))}
                    </td>
                    <td>
                      <span className={`badge ${week.estado}`}>{ESTADO_TEXT[week.estado]}</span>
                    </td>
                    <td className={below ? "num warn-soft" : "num"}>
                      {hoursVsTarget(week.total, week.objetivo)}
                    </td>
                    <td>
                      <SentBy week={week} />
                    </td>
                    <td>
                      <WeekAction week={week} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function AdminWeeksPage({ searchParams }: PageProps<"/admin/semanas">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthedPage adminOnly>
        {() => (
          <>
            <h1>Semanas del equipo</h1>
            <p className="muted">
              Semanas pasadas y en curso de cada usuario. Sin fechas, las últimas 8 semanas.
              Puedes enviar en nombre de un empleado las que estén pendientes y devolver a
              borrador las enviadas.
            </p>
            <Weeks params={searchParams} />
          </>
        )}
      </AuthedPage>
    </Suspense>
  );
}
