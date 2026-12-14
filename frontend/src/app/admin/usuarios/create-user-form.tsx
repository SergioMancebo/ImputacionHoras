"use client";

import { useActionState } from "react";

import type { FormState } from "@/lib/types";

import { createUserAction } from "./actions";

export function CreateUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createUserAction,
    {},
  );

  return (
    <form action={action} className="card grid-form" aria-label="Nuevo usuario">
      <label>
        Nombre
        <input name="nombre" required maxLength={120} />
      </label>
      <label>
        Email
        <input name="email" type="email" required />
      </label>
      <label>
        Contraseña inicial
        <input name="password" type="password" minLength={8} required autoComplete="new-password" />
      </label>
      <label>
        Rol
        <select name="rol" defaultValue="employee">
          <option value="employee">Empleado</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <label>
        Jornada (h/día)
        <input name="jornada_diaria" type="number" min="0.25" max="24" step="0.25" defaultValue="8" required />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear usuario"}
      </button>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="ok">
          {state.ok}
        </p>
      )}
    </form>
  );
}
