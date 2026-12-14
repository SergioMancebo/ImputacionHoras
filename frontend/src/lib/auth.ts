import { redirect } from "next/navigation";

import { apiFetch } from "./api";
import type { User } from "./types";

/** Usuario de la sesión según el backend, o null si no hay sesión válida. */
export async function getCurrentUser(): Promise<User | null> {
  const result = await apiFetch<User>("/auth/me");
  return result.ok ? result.data : null;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Solo admin. Un empleado que llega aquí vuelve a su página de inicio. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.rol !== "admin") redirect("/");
  return user;
}
