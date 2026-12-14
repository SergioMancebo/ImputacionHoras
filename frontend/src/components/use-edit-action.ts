"use client";

import { type FormEvent, startTransition, useActionState } from "react";

import type { FormState } from "@/lib/types";

/**
 * Para formularios de edición. Con `<form action>`, React vacía el formulario al
 * terminar la acción y los <select> vuelven a su primera opción, no al valor
 * guardado. Aquí se envía con onSubmit, sin ese reseteo: los campos se quedan
 * con lo que el usuario acaba de guardar.
 */
export function useEditAction(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, {});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  }

  return { state, onSubmit, pending };
}
