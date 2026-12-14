"use client";

import { useState, useTransition } from "react";

import { deleteEntryAction, updateEntryAction } from "@/app/week-actions";
import { FormMessages } from "@/components/form-messages";
import { formatHours } from "@/lib/format";
import type { CatalogProject, FormState, TimeEntry } from "@/lib/types";

import { DaySelect } from "./day-select";
import { ProjectTaskSelect } from "./project-task-select";

type Mode = "view" | "edit" | "confirm-delete";

/** Una imputación: se ve, se edita en línea o se borra con confirmación en la página. */
export function EntryItem({
  entry,
  catalog,
  monday,
  today,
  readOnly,
}: {
  entry: TimeEntry;
  catalog: CatalogProject[];
  monday: string;
  today: string;
  readOnly: boolean;
}) {
  const [mode, setMode] = useState<Mode>("view");
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const inactive = !entry.project_activo || !entry.task_activo;
  const label = `${entry.project_nombre} / ${entry.task_nombre}`;

  function run(action: () => Promise<FormState>) {
    startTransition(async () => {
      const result = await action();
      setState(result);
      if (result.ok) setMode("view");
    });
  }

  if (mode === "edit") {
    return (
      <li aria-label={label} className="entry editing">
        <form
          className="grid-form"
          aria-label="Editar imputación"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            run(() => updateEntryAction(entry.id, data));
          }}
        >
          <ProjectTaskSelect catalog={catalog} current={entry} />
          <DaySelect monday={monday} today={today} defaultValue={entry.date} />
          <label>
            Horas
            <input
              name="hours"
              type="number"
              min="0.25"
              max="24"
              step="0.25"
              defaultValue={Number(entry.hours)}
              required
              autoFocus
            />
          </label>
          <label className="wide">
            Descripción (opcional)
            <input name="description" defaultValue={entry.description} maxLength={500} />
          </label>
          <button type="submit" disabled={pending}>
            Guardar cambios
          </button>
          <button type="button" className="secondary" onClick={() => setMode("view")}>
            Cancelar
          </button>
          <FormMessages state={state} />
        </form>
      </li>
    );
  }

  return (
    <li aria-label={label} className="entry">
      <span className="entry-what">
        <strong>{entry.project_nombre}</strong> / {entry.task_nombre}
        {inactive && <span className="badge inactive-tag">inactivo</span>}
      </span>
      <span className="entry-hours">{formatHours(entry.hours)}</span>
      <span className="entry-desc">{entry.description}</span>
      {!readOnly && mode === "view" && (
        <span className="entry-actions">
          <button type="button" className="secondary" onClick={() => setMode("edit")}>
            Editar
          </button>
          <button type="button" className="danger" onClick={() => setMode("confirm-delete")}>
            Borrar
          </button>
        </span>
      )}
      {mode === "confirm-delete" && (
        <span className="entry-actions" role="group" aria-label="Confirmar borrado">
          ¿Borrar esta imputación?
          <button
            type="button"
            className="danger"
            disabled={pending}
            onClick={() => run(() => deleteEntryAction(entry.id))}
          >
            Sí, borrar
          </button>
          <button type="button" className="secondary" onClick={() => setMode("view")}>
            No
          </button>
        </span>
      )}
      <FormMessages state={state.error ? state : {}} />
    </li>
  );
}
