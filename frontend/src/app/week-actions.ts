"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiFetch, type ApiResult } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/session";
import type { ActionResult, EntryInput, StatusChange, TimeEntry } from "@/lib/types";

/**
 * Acciones de la matriz. No refrescan la página: la matriz se actualiza con lo que
 * devuelven, para no perder el foco ni lo que se esté escribiendo en otra celda.
 */
async function answer<T>(result: ApiResult<T>): Promise<ActionResult<T>> {
  if (result.status === 401) {
    (await cookies()).delete(SESSION_COOKIE);
    redirect("/login");
  }
  return result.ok ? { data: result.data } : { error: result.error };
}

export async function saveEntryAction(
  id: number | null,
  input: EntryInput,
): Promise<ActionResult<{ entry: TimeEntry }>> {
  const path = id === null ? "/time-entries" : `/time-entries/${id}`;
  return answer(
    await apiFetch<{ entry: TimeEntry }>(path, {
      method: id === null ? "POST" : "PUT",
      body: input,
    }),
  );
}

export async function deleteEntryAction(id: number): Promise<ActionResult<null>> {
  return answer(await apiFetch<null>(`/time-entries/${id}`, { method: "DELETE" }));
}

export async function submitEntriesAction(ids: number[]): Promise<ActionResult<StatusChange>> {
  return answer(
    await apiFetch<StatusChange>("/time-entries/submit", { method: "POST", body: { ids } }),
  );
}
