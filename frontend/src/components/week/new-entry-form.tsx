"use client";

import { useRef, useState, useTransition } from "react";

import { createEntryAction } from "@/app/week-actions";
import { FormMessages } from "@/components/form-messages";
import type { CatalogProject, FormState } from "@/lib/types";

import { DaySelect } from "./day-select";
import { ProjectTaskSelect } from "./project-task-select";

/**
 * Alta rápida: proyecto, tarea, día, horas y descripción; Enter guarda.
 * Tras guardar se quedan el proyecto, la tarea y el día, y se vacían horas y
 * descripción para seguir imputando. Si hay error no se pierde nada de lo escrito.
 */
export function NewEntryForm({
  catalog,
  monday,
  today,
  defaultDay,
}: {
  catalog: CatalogProject[];
  monday: string;
  today: string;
  defaultDay: string;
}) {
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const hours = useRef<HTMLInputElement>(null);
  const description = useRef<HTMLInputElement>(null);

  if (catalog.length === 0) {
    return <p className="card">No hay proyectos activos en los que imputar.</p>;
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createEntryAction(data);
      setState(result);
      if (result.ok && hours.current && description.current) {
        hours.current.value = "";
        description.current.value = "";
        hours.current.focus();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="card grid-form entry-form" aria-label="Nueva imputación">
      <ProjectTaskSelect catalog={catalog} />
      <DaySelect monday={monday} today={today} defaultValue={defaultDay} />
      <label>
        Horas
        <input
          ref={hours}
          name="hours"
          type="number"
          min="0.25"
          max="24"
          step="0.25"
          inputMode="decimal"
          required
          autoFocus
        />
      </label>
      <label className="wide">
        Descripción (opcional)
        <input ref={description} name="description" maxLength={500} />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Imputar"}
      </button>
      <FormMessages state={state} />
    </form>
  );
}
