import { apiFetch } from "@/lib/api";
import type { CatalogProject, Week } from "@/lib/types";
import { todayIn, weekFromParam } from "@/lib/week";

import { WeekMatrix } from "./week-matrix";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

/** Pantalla principal: la matriz de la semana del usuario. */
export async function WeekView({ semana }: { semana: unknown }) {
  const monday = weekFromParam(semana, todayIn(TIMEZONE));
  const [week, catalog] = await Promise.all([
    apiFetch<Week>(`/weeks/${monday}`),
    apiFetch<CatalogProject[]>("/catalog"),
  ]);
  if (!week.ok || !catalog.ok) {
    return (
      <p role="alert" className="error">
        {!week.ok ? week.error : !catalog.ok ? catalog.error : ""}
      </p>
    );
  }
  return <WeekMatrix key={monday} week={week.data} catalog={catalog.data} />;
}
