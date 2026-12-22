"use client";

import { useActionState } from "react";

import { FormMessages } from "@/components/form-messages";
import { useEditAction } from "@/components/use-edit-action";
import type { FormState, Partida } from "@/lib/types";

import { createPartidaAction, updatePartidaAction } from "./actions";

/** Fila editable de una partida: código, descripción, horas estimadas y estado. */
export function PartidaRow({ partida }: { partida: Partida }) {
  const { state, onSubmit, pending } = useEditAction(updatePartidaAction.bind(null, partida.id));
  const formId = `partida-${partida.id}`;

  return (
    <tr
      aria-label={`${partida.codigo} ${partida.descripcion}`}
      className={partida.activo ? undefined : "inactive"}
    >
      <td>
        <input
          name="codigo"
          form={formId}
          defaultValue={partida.codigo}
          required
          maxLength={20}
          aria-label="Código de la partida"
          className="narrow"
        />
      </td>
      <td>
        <input
          name="descripcion"
          form={formId}
          defaultValue={partida.descripcion}
          required
          maxLength={200}
          aria-label="Descripción de la partida"
          className="wide"
        />
      </td>
      <td>
        <input
          name="horas_estimadas"
          form={formId}
          inputMode="decimal"
          defaultValue={
            partida.horas_estimadas === null
              ? ""
              : String(Number(partida.horas_estimadas)).replace(".", ",")
          }
          placeholder="Sin estimar"
          aria-label="Horas estimadas"
          className="narrow"
        />
      </td>
      <td>
        <select
          name="activo"
          form={formId}
          defaultValue={String(partida.activo)}
          aria-label="Estado de la partida"
        >
          <option value="true">Activa</option>
          <option value="false">Inactiva</option>
        </select>
      </td>
      <td>
        <form id={formId} onSubmit={onSubmit}>
          <button type="submit" className="secondary" disabled={pending}>
            Guardar
          </button>
        </form>
        <FormMessages state={state} />
      </td>
    </tr>
  );
}

/** Añadir una partida. Siempre se crea dentro de su capítulo. */
export function AddPartidaForm({ chapterId }: { chapterId: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createPartidaAction.bind(null, chapterId),
    {},
  );

  return (
    <form action={action} className="grid-form" aria-label="Nueva partida">
      <label>
        Código de la nueva partida
        <input name="codigo" required maxLength={20} />
      </label>
      <label>
        Descripción
        <input name="descripcion" required maxLength={200} />
      </label>
      <label>
        Horas estimadas (opcional)
        <input name="horas_estimadas" inputMode="decimal" />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Añadiendo…" : "Añadir partida"}
      </button>
      <FormMessages state={state} />
    </form>
  );
}
