import Link from "next/link";
import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { FiltersForm } from "@/components/filters-form";
import { PagesNav } from "@/components/pages-nav";
import { apiFetch } from "@/lib/api";
import {
  PAGE_SIZE,
  apiQuery,
  pageHref,
  readEntryFilters,
  readPage,
  type EntryFilters,
} from "@/lib/entry-filters";
import { hours2 } from "@/lib/summary";
import type { AdminEntries, Project, User, UserHours } from "@/lib/types";
import { todayIn } from "@/lib/week";

import { SelectableEntries } from "./selectable-entries";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";
const SCREEN = "/admin/envios";

function HoursByUser({ rows, filters }: { rows: UserHours[]; filters: EntryFilters }) {
  return (
    <section aria-label="Horas por usuario" className="consumption">
      <h2>Horas por usuario</h2>
      <p className="muted">Con las mismas fechas y filtros, en cualquier estado.</p>
      <div className="table-scroll card">
        <table className="table" aria-label="Horas por usuario">
          <thead>
            <tr>
              <th>Usuario</th>
              <th className="num">En borrador</th>
              <th className="num">Enviadas</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.user_id}>
                <td>
                  <Link href={pageHref(SCREEN, { ...filters, usuario: String(row.user_id) }, 1)}>
                    {row.user_nombre}
                  </Link>{" "}
                  <span className="muted">{row.user_email}</span>
                </td>
                <td className="num">{hours2(row.borrador)}</td>
                <td className="num">{hours2(row.enviadas)}</td>
                <td className="num">{hours2(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function Submissions({ params }: { params: Record<string, unknown> }) {
  const filters = readEntryFilters(params, todayIn(TIMEZONE), SCREEN);
  const page = readPage(params);
  const query = apiQuery(filters);
  const anyState = apiQuery({ ...filters, estado: "all" });
  const [users, projects, entries, byUser] = await Promise.all([
    apiFetch<User[]>("/users"),
    apiFetch<Project[]>("/projects"),
    apiFetch<AdminEntries>(
      `/admin/entries?${query}&limit=${PAGE_SIZE}&offset=${(page - 1) * PAGE_SIZE}`,
    ),
    apiFetch<UserHours[]>(`/admin/hours-by-user?${anyState}`),
  ]);
  for (const result of [users, projects, entries, byUser]) {
    if (!result.ok) {
      return (
        <p role="alert" className="error">
          {result.error}
        </p>
      );
    }
  }
  if (!users.ok || !projects.ok || !entries.ok || !byUser.ok) return null;
  const { count, total } = entries.data;
  return (
    <>
      <FiltersForm
        key={query.toString()}
        screen={SCREEN}
        filters={filters}
        users={users.data}
        projects={projects.data}
      />
      <p aria-label="Total filtrado">
        <strong>{count}</strong> {count === 1 ? "imputación" : "imputaciones"} ·{" "}
        <strong>{hours2(total)}</strong>
      </p>
      {/* Siempre montado, para que el mensaje del último cambio no se pierda al vaciarse. */}
      <SelectableEntries
        key={`${query}-${page}`}
        entries={entries.data.entries}
        timeZone={TIMEZONE}
      />
      <PagesNav screen={SCREEN} filters={filters} page={page} count={count} />
      <HoursByUser rows={byUser.data} filters={filters} />
    </>
  );
}

async function SubmissionsPage({ searchParams }: PageProps<"/admin/envios">) {
  const params = await searchParams;
  return (
    <AuthedPage adminOnly>
      {() => (
        <>
          <h1>Envíos</h1>
          <p className="muted">
            Selecciona imputaciones para enviarlas en nombre del empleado o, si ya están
            enviadas, devolverlas a borrador para que pueda corregirlas. Sin filtros, los
            borradores de este mes.
          </p>
          <Submissions params={params} />
        </>
      )}
    </AuthedPage>
  );
}

export default function Page(props: PageProps<"/admin/envios">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SubmissionsPage {...props} />
    </Suspense>
  );
}
