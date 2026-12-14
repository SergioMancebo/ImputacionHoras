import { cookies } from "next/headers";

import { errorMessage } from "./api-errors";
import { SESSION_COOKIE } from "./session";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string };

/**
 * Llama al backend desde el servidor de Next, con el JWT de la cookie de sesión.
 * El navegador nunca habla con el backend ni ve el token.
 */
export async function apiFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<ApiResult<T>> {
  const token =
    init.token !== undefined
      ? init.token
      : (await cookies()).get(SESSION_COOKIE)?.value;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 503, error: "No se puede conectar con el servidor" };
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, status: response.status, error: errorMessage(payload?.detail) };
  }
  return { ok: true, status: response.status, data: payload as T };
}
