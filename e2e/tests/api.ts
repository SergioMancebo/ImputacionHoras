/**
 * Preparación de datos por API, contra el backend de e2e (:8100), para que cada
 * prueba tenga su propio empleado, proyecto y partidas sin pasar por la interfaz.
 */
import { expect, type APIRequestContext } from "@playwright/test";

import { ADMIN_EMAIL, ADMIN_PASSWORD } from "./helpers";

export const BACKEND_URL = "http://localhost:8100";

export type Partida = { id: number; codigo: string; descripcion: string };

export type Project = {
  id: number;
  nombre: string;
  chapters: { id: number; codigo: string; partidas: Partida[] }[];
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

/** Proyecto con el capítulo «1 · TRABAJOS» y sus partidas 101, 102… de 10 h cada una. */
export async function createProject(
  request: APIRequestContext,
  admin: string,
  nombre: string,
  partidas: string[],
): Promise<Project & { partidas: Partida[] }> {
  let project: Project = await call(request, "post", "/projects", admin, {
    nombre,
    cliente_departamento: "Cliente E2E",
  });
  project = await call(request, "post", `/projects/${project.id}/chapters`, admin, {
    codigo: "1",
    descripcion: "TRABAJOS",
  });
  for (const [i, descripcion] of partidas.entries()) {
    project = await call(request, "post", `/chapters/${project.chapters[0].id}/partidas`, admin, {
      codigo: String(101 + i),
      descripcion,
      horas_estimadas: "10",
    });
  }
  return { ...project, partidas: project.chapters[0].partidas };
}

export async function setPartidaActive(
  request: APIRequestContext,
  admin: string,
  partidaId: number,
  activo: boolean,
) {
  await call(request, "patch", `/partidas/${partidaId}`, admin, { activo });
}

export async function createEntry(
  request: APIRequestContext,
  token: string,
  entry: { date: string; partida_id: number; hours: string; description?: string },
): Promise<number> {
  const body = await call(request, "post", "/time-entries", token, { description: "", ...entry });
  return body.entry.id;
}

export async function submitEntries(request: APIRequestContext, token: string, ids: number[]) {
  return call(request, "post", "/time-entries/submit", token, { ids });
}

/** Lo que hay guardado de verdad en una semana, sin pasar por la pantalla. */
export async function savedEntries(request: APIRequestContext, token: string, monday: string) {
  const week = await call(request, "get", `/weeks/${monday}`, token);
  return (
    week.entries as {
      date: string;
      partida_codigo: string;
      hours: string;
      description: string;
      status: string;
    }[]
  ).map((e) => [e.date, e.partida_codigo, e.hours, e.description, e.status]);
}
