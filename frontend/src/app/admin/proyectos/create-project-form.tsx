"use client";

import { useActionState } from "react";

import { FormMessages } from "@/components/form-messages";
import type { FormState } from "@/lib/types";

import { createProjectAction } from "./actions";

export function CreateProjectForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createProjectAction,
    {},
  );

  return (
    <form action={action} className="card grid-form" aria-label="Nuevo proyecto">
      <label>
        Nombre
        <input name="nombre" required maxLength={120} />
      </label>
      <label>
        Cliente o departamento
        <input name="cliente_departamento" required maxLength={120} />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear proyecto"}
      </button>
      <FormMessages state={state} />
    </form>
  );
}
