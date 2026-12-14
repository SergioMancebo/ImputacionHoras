/**
 * Preparación de datos por API, contra el backend de e2e (:8100), para que cada
 * prueba tenga su propio empleado, proyecto y tareas sin pasar por la interfaz.
 */
import { execFileSync } from "node:child_process";

import { expect, type APIRequestContext } from "@playwright/test";

import { ADMIN_EMAIL, ADMIN_PASSWORD } from "./helpers";

export const BACKEND_URL = "http://localhost:8100";

export type Project = {
  id: number;
  nombre: string;
  tasks: { id: number; nombre: string }[];
};

async function call(
  request: APIRequestContext,
  method: "get" | "post" | "patch",
  path: string,
  token: string | null,
  data?: unknown,
) {
  const response = await request[method](`${BACKEND_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return response.json();
}

export async function tokenFor(request: APIRequestContext, email: string, password: string) {
  const body = await call(request, "post", "/auth/login", null, { email, password });
  return body.access_token as string;
}

export const adminToken = (request: APIRequestContext) =>
  tokenFor(request, ADMIN_EMAIL, ADMIN_PASSWORD);

export async function createEmployee(
  request: APIRequestContext,
  admin: string,
  email: string,
  password: string,
  nombre = "Empleado Semana",
): Promise<{ id: number }> {
  return call(request, "post", "/users", admin, { nombre, email, password });
}

export async function createProject(
  request: APIRequestContext,
  admin: string,
  nombre: string,
  tasks: string[],
): Promise<Project> {
  let project: Project = await call(request, "post", "/projects", admin, {
    nombre,
    cliente_departamento: "Cliente E2E",
  });
  for (const task of tasks) {
    project = await call(request, "post", `/projects/${project.id}/tasks`, admin, {
      nombre: task,
      horas_estimadas: "10",
    });
  }
  return project;
}

export async function setTaskActive(
  request: APIRequestContext,
  admin: string,
  taskId: number,
  activo: boolean,
) {
  await call(request, "patch", `/tasks/${taskId}`, admin, { activo });
}

export async function createEntry(
  request: APIRequestContext,
  token: string,
  entry: { date: string; project_id: number; task_id: number; hours: string; description?: string },
) {
  return call(request, "post", "/time-entries", token, { description: "", ...entry });
}

export async function submitWeek(request: APIRequestContext, token: string, monday: string) {
  return call(request, "post", `/weeks/${monday}/submit`, token);
}

/** Marca una semana como enviada directamente en la BD de e2e, sin pasar por la API. */
export function submitWeekInDb(userId: number, monday: string) {
  const user = process.env.POSTGRES_USER ?? "";
  const db = `${process.env.POSTGRES_DB}_e2e`;
  execFileSync("docker", [
    "exec",
    "imputacion-db",
    "psql",
    "-U",
    user,
    "-d",
    db,
    "-c",
    `INSERT INTO weekly_submissions (user_id, week_start_date, estado, submitted_at) ` +
      `VALUES (${Number(userId)}, '${monday}', 'submitted', now())`,
  ]);
}
