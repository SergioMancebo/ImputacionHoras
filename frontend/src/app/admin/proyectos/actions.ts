"use server";

import { apiFetch } from "@/lib/api";
import { chapterPayload, partidaPayload, projectPayload } from "@/lib/catalog-form";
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

export async function createChapterAction(
  projectId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/projects/${projectId}/chapters`, {
    method: "POST",
    body: chapterPayload(form),
  });
  return finishMutation(result, () => "Capítulo añadido");
}

export async function updateChapterAction(
  chapterId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/chapters/${chapterId}`, {
    method: "PATCH",
    body: chapterPayload(form),
  });
  return finishMutation(result, () => "Capítulo guardado");
}

export async function createPartidaAction(
  chapterId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/chapters/${chapterId}/partidas`, {
    method: "POST",
    body: partidaPayload(form),
  });
  return finishMutation(result, () => "Partida añadida");
}

export async function updatePartidaAction(
  partidaId: number,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await apiFetch<Project>(`/partidas/${partidaId}`, {
    method: "PATCH",
    body: partidaPayload(form),
  });
  return finishMutation(result, () => "Partida guardada");
}
