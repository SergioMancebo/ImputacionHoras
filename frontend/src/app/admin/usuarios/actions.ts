"use server";

import { apiFetch } from "@/lib/api";
import { finishMutation } from "@/lib/mutations";
import type { FormState, User } from "@/lib/types";
import { userPayload } from "@/lib/user-form";

export async function createUserAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await apiFetch<User>("/users", {
    method: "POST",
    body: userPayload(form, { isNew: true }),
  });
  return finishMutation(result, (user) => `Usuario ${user.email} creado`);
}

export async function updateUserAction(
  userId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<User>(`/users/${userId}`, {
    method: "PATCH",
    body: userPayload(form, { isNew: false }),
  });
  return finishMutation(result, () => "Cambios guardados");
}
