"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiFetch, type ApiResult } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/session";
import type { FormState, User } from "@/lib/types";
import { userPayload } from "@/lib/user-form";

async function finish(result: ApiResult<User>, ok: string): Promise<FormState> {
  if (result.status === 401) {
    (await cookies()).delete(SESSION_COOKIE);
    redirect("/login");
  }
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok };
}

export async function createUserAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await apiFetch<User>("/users", {
    method: "POST",
    body: userPayload(form, { isNew: true }),
  });
  return finish(result, result.ok ? `Usuario ${result.data.email} creado` : "");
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
  return finish(result, "Cambios guardados");
}
