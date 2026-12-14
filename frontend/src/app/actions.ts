"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiFetch } from "@/lib/api";
import { SESSION_COOKIE, safeNextPath, sessionCookieOptions } from "@/lib/session";
import type { LoginState, User } from "@/lib/types";

type LoginResponse = { access_token: string; expires_in: number; user: User };

/** Si el login falla, devuelve el email para que el formulario lo conserve (la contraseña no). */
export async function loginAction(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const result = await apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    token: null,
    body: { email, password: String(form.get("password") ?? "") },
  });
  if (!result.ok) return { error: result.error, email };

  (await cookies()).set(
    SESSION_COOKIE,
    result.data.access_token,
    sessionCookieOptions(result.data.expires_in),
  );
  redirect(safeNextPath(form.get("next")));
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
