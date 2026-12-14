"use server";

import { apiFetch } from "@/lib/api";
import { projectPayload, taskPayload } from "@/lib/catalog-form";
import { finishMutation } from "@/lib/mutations";
import type { FormState, Project } from "@/lib/types";

export async function createProjectAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>("/projects", {
    method: "POST",
    body: projectPayload(form),
  });
  return finishMutation(result, (p) => `Proyecto «${p.nombre}» creado`);
}

export async function updateProjectAction(
  projectId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/projects/${projectId}`, {
    method: "PATCH",
    body: projectPayload(form),
  });
  return finishMutation(result, () => "Proyecto guardado");
}

export async function createTaskAction(
  projectId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/projects/${projectId}/tasks`, {
    method: "POST",
    body: taskPayload(form),
  });
  return finishMutation(result, () => "Tarea añadida");
}

export async function updateTaskAction(
  taskId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/tasks/${taskId}`, {
    method: "PATCH",
    body: taskPayload(form),
  });
  return finishMutation(result, () => "Tarea guardada");
}
