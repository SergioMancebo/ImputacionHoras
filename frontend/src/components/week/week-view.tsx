import { apiFetch } from "@/lib/api";
import type { CatalogProject, Week } from "@/lib/types";
import { canSubmit, formatDateTime } from "@/lib/submit";
import { defaultDay, todayIn, weekFromParam } from "@/lib/week";

import { EntryList } from "./entry-list";
import { NewEntryForm } from "./new-entry-form";
import { SubmitWeek } from "./submit-week";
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
        <div className="card notice">
          <p role="note">Esta semana está enviada: no se puede imputar, editar ni borrar.</p>
          {week.data.submitted_at && (
            <p className="muted">
              Enviada el {formatDateTime(week.data.submitted_at, TIMEZONE)}. Si necesitas
              corregirla, pide a un administrador que la devuelva a borrador.
            </p>
          )}
        </div>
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
      {canSubmit(monday, today, week.data.estado) && (
        <SubmitWeek
          key={`enviar-${monday}`}
          monday={monday}
          total={week.data.total}
          jornada={week.data.jornada_diaria}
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
