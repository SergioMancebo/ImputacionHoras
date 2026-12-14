"use server";

import { apiFetch } from "@/lib/api";
import { finishMutation } from "@/lib/mutations";
import type { FormState } from "@/lib/types";

export async function reopenWeekAction(userId: number, monday: string): Promise<FormState> {
  const result = await apiFetch<{ estado: string }>(
    `/admin/weeks/${userId}/${monday}/reopen`,
    { method: "POST" },
  );
  return finishMutation(result, () => "Semana devuelta a borrador");
}

export async function submitWeekForAction(userId: number, monday: string): Promise<FormState> {
  const result = await apiFetch<{ estado: string }>(
    `/admin/weeks/${userId}/${monday}/submit`,
    { method: "POST" },
  );
  return finishMutation(result, () => "Semana enviada");
}
