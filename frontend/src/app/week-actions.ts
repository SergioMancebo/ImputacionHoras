"use server";

import { apiFetch } from "@/lib/api";
import { entryPayload } from "@/lib/entry-form";
import { finishMutation } from "@/lib/mutations";
import type { FormState } from "@/lib/types";

type WriteResult = { supera_jornada: boolean; day_total: string };

function savedMessage(result: WriteResult): string {
  return result.supera_jornada
    ? "Guardado. ⚠ Ese día supera tu jornada."
    : "Guardado";
}

export async function createEntryAction(form: FormData): Promise<FormState> {
  const result = await apiFetch<WriteResult>("/time-entries", {
    method: "POST",
    body: entryPayload(form),
  });
  return finishMutation(result, savedMessage);
}

export async function updateEntryAction(id: number, form: FormData): Promise<FormState> {
  const result = await apiFetch<WriteResult>(`/time-entries/${id}`, {
    method: "PUT",
    body: entryPayload(form),
  });
  return finishMutation(result, savedMessage);
}

export async function deleteEntryAction(id: number): Promise<FormState> {
  const result = await apiFetch<null>(`/time-entries/${id}`, { method: "DELETE" });
  return finishMutation(result, () => "Imputación borrada");
}

export async function submitWeekAction(monday: string): Promise<FormState> {
  const result = await apiFetch<{ estado: string }>(`/weeks/${monday}/submit`, {
    method: "POST",
  });
  return finishMutation(result, () => "Semana enviada");
}
