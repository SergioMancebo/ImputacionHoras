import { apiFetch } from "@/lib/api";
import type { CatalogProject, Week } from "@/lib/types";
import { defaultDay, todayIn, weekFromParam } from "@/lib/week";

import { EntryList } from "./entry-list";
import { NewEntryForm } from "./new-entry-form";
import { WeekNav } from "./week-nav";
import { WeekSummary } from "./week-summary";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Madrid";

/** Pantalla principal: la semana del usuario, sus totales y la imputación rápida. */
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
  const today = week.data.hoy;
  const readOnly = week.data.estado === "submitted";
  const firstDay = defaultDay(monday, today);

  return (
    <>
      <WeekNav monday={monday} today={today} estado={week.data.estado} />
      <WeekSummary week={week.data} />
      {readOnly ? (
        <p role="note" className="card notice">
          Esta semana está enviada: no se puede imputar, editar ni borrar.
        </p>
      ) : firstDay === null ? (
        <p role="note" className="card notice">
          Semana futura: todavía no se pueden imputar horas.
        </p>
      ) : (
        <NewEntryForm
          key={monday}
          catalog={catalog.data}
          monday={monday}
          today={today}
          defaultDay={firstDay}
        />
      )}
      <h2>Imputaciones</h2>
      <EntryList
        entries={week.data.entries}
        catalog={catalog.data}
        monday={monday}
        today={today}
        readOnly={readOnly}
      />
    </>
  );
}
