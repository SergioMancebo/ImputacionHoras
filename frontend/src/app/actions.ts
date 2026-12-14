"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiFetch } from "@/lib/api";
import { SESSION_COOKIE, safeNextPath, sessionCookieOptions } from "@/lib/session";
import type { FormState, User } from "@/lib/types";

type LoginResponse = { access_token: string; expires_in: number; user: User };

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    token: null,
    body: { email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") },
  });
  if (!result.ok) return { error: result.error };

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
