import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { ApiResult } from "./api";
import { SESSION_COOKIE } from "./session";
import type { FormState } from "./types";

/**
 * Cierra una Server Action que llama al backend: si la sesión ha caducado lleva
 * al login; si hay error lo devuelve al formulario; si va bien refresca la página.
 */
export async function finishMutation<T>(
  result: ApiResult<T>,
  ok: (data: T) => string,
): Promise<FormState> {
  if (result.status === 401) {
    (await cookies()).delete(SESSION_COOKIE);
    redirect("/login");
  }
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok: ok(result.data) };
}
