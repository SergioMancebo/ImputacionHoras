"use client";

import { useActionState } from "react";

import type { FormState, User } from "@/lib/types";

import { updateUserAction } from "./actions";

/** Una fila editable. El admin no puede quitarse el rol ni desactivarse a sí mismo. */
export function UserRow({ user, isSelf }: { user: User; isSelf: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateUserAction.bind(null, user.id),
    {},
  );
  const formId = `usuario-${user.id}`;

  return (
    <tr aria-label={user.email} className={user.activo ? undefined : "inactive"}>
      <td>{user.nombre}</td>
      <td>{user.email}</td>
      <td>
        <select name="rol" form={formId} defaultValue={user.rol} disabled={isSelf} aria-label="Rol">
          <option value="employee">Empleado</option>
          <option value="admin">Admin</option>
        </select>
      </td>
      <td>
        <input
          name="jornada_diaria"
          form={formId}
          type="number"
          min="0.25"
          max="24"
          step="0.25"
          defaultValue={Number(user.jornada_diaria)}
          aria-label="Jornada"
          className="narrow"
        />
      </td>
      <td>
        <select
          name="activo"
          form={formId}
          defaultValue={String(user.activo)}
          disabled={isSelf}
          aria-label="Estado"
        >
          <option value="true">Activo</option>
          <option value="false">Inactivo</option>
        </select>
      </td>
      <td>
        <input
          name="password"
          form={formId}
          type="password"
          minLength={8}
          placeholder="Sin cambios"
          autoComplete="new-password"
          aria-label="Nueva contraseña"
        />
      </td>
      <td>
        <form id={formId} action={action}>
          <button type="submit" disabled={pending}>
            Guardar
          </button>
        </form>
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
      </td>
    </tr>
  );
}
