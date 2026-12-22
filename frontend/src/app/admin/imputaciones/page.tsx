import { Suspense } from "react";

import { AuthedPage, PageLoading } from "@/components/authed-page";
import { FiltersForm } from "@/components/filters-form";
import { PagesNav } from "@/components/pages-nav";
import { apiFetch } from "@/lib/api";
import { PAGE_SIZE, apiQuery, readEntryFilters, readPage } from "@/lib/entry-filters";
import type { AdminEntries, Project, ProjectConsumption, User } from "@/lib/types";
import { todayIn } from "@/lib/week";

import { ConsumptionTable } from "./consumption-table";
import { EntriesTable } from "./entries-table";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

/** Va dentro de la sesión (ya dinámica), así el mes por defecto es el de hoy. */
async function Control({ params }: { params: Record<string, unknown> }) {
  const filters = readEntryFilters(params, todayIn(TIMEZONE));
  const page = readPage(params);
  const query = apiQuery(filters);
  const [users, projects, entries, consumption] = await Promise.all([
    apiFetch<User[]>("/users"),
    apiFetch<Project[]>("/projects"),
    apiFetch<AdminEntries>(
      `/admin/entries?${query}&limit=${PAGE_SIZE}&offset=${(page - 1) * PAGE_SIZE}`,
    ),
    apiFetch<ProjectConsumption[]>(`/admin/consumption?${query}`),
  ]);
  for (const result of [users, projects, entries, consumption]) {
    if (!result.ok) {
      return (
        <p role="alert" className="error">
          {result.error}
        </p>
      );
    }
  }
  if (!users.ok || !projects.ok || !entries.ok || !consumption.ok) return null;
  return (
    <>
      <FiltersForm
        key={query.toString()}
        screen="/admin/imputaciones"
        filters={filters}
        users={users.data}
        projects={projects.data}
      />
      <EntriesTable data={entries.data} filters={filters} />
      <PagesNav
        screen="/admin/imputaciones"
        filters={filters}
        page={page}
        count={entries.data.count}
      />
      <ConsumptionTable projects={consumption.data} />
    </>
  );
}

async function ControlPage({ searchParams }: PageProps<"/admin/imputaciones">) {
  const params = await searchParams;
  return (
    <AuthedPage adminOnly>
      {() => (
        <>
          <h1>Imputaciones del equipo</h1>
          <Control params={params} />
        </>
      )}
    </AuthedPage>
  );
}

export default function Page(props: PageProps<"/admin/imputaciones">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ControlPage {...props} />
    </Suspense>
  );
}
