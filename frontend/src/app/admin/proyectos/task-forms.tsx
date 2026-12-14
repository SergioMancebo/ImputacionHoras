"use client";

import { useActionState } from "react";

import { FormMessages } from "@/components/form-messages";
import { useEditAction } from "@/components/use-edit-action";
import type { FormState, Task } from "@/lib/types";

import { createTaskAction, updateTaskAction } from "./actions";

/** Fila editable de una tarea: nombre, horas estimadas y estado. */
export function TaskRow({ task }: { task: Task }) {
  const { state, onSubmit, pending } = useEditAction(updateTaskAction.bind(null, task.id));
  const formId = `tarea-${task.id}`;

  return (
    <tr aria-label={task.nombre} className={task.activo ? undefined : "inactive"}>
      <td>
        <input
          name="nombre"
          form={formId}
          defaultValue={task.nombre}
          required
          maxLength={120}
          aria-label="Nombre de la tarea"
        />
      </td>
      <td>
        <input
          name="horas_estimadas"
          form={formId}
          type="number"
          min="0"
          max="9999.99"
          step="0.25"
          defaultValue={Number(task.horas_estimadas)}
          required
          aria-label="Horas estimadas"
          className="narrow"
        />
      </td>
      <td>
        <select
          name="activo"
          form={formId}
          defaultValue={String(task.activo)}
          aria-label="Estado de la tarea"
        >
          <option value="true">Activa</option>
          <option value="false">Inactiva</option>
        </select>
      </td>
      <td>
        <form id={formId} onSubmit={onSubmit}>
          <button type="submit" disabled={pending}>
            Guardar
          </button>
        </form>
        <FormMessages state={state} />
      </td>
    </tr>
  );
}

/** Añadir una tarea. Siempre se crea dentro del proyecto de la tarjeta. */
export function AddTaskForm({ projectId }: { projectId: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createTaskAction.bind(null, projectId),
    {},
  );

  return (
    <form action={action} className="grid-form" aria-label="Nueva tarea">
      <label>
        Nueva tarea
        <input name="nombre" required maxLength={120} />
      </label>
      <label>
        Horas estimadas
        <input
          name="horas_estimadas"
          type="number"
          min="0"
          max="9999.99"
          step="0.25"
          defaultValue="0"
          required
        />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Añadiendo…" : "Añadir tarea"}
      </button>
      <FormMessages state={state} />
    </form>
  );
}
