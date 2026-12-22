"use server";

import { apiFetch } from "@/lib/api";
import { finishMutation } from "@/lib/mutations";
import { hours2 } from "@/lib/summary";
import type { FormState, StatusChange } from "@/lib/types";

/** Envía en nombre del empleado o devuelve a borrador, solo esas imputaciones. */
export async function changeStatusAction(
  action: "submit" | "reopen",
  ids: number[],
): Promise<FormState> {
  const result = await apiFetch<StatusChange>(
    `/admin/entries/${action === "submit" ? "submit" : "reopen"}`,
    { method: "POST", body: { ids } },
  );
  return finishMutation(result, ({ ids: done, hours }) =>
    [
      done.length === 1 ? "1 imputación" : `${done.length} imputaciones`,
      `(${hours2(hours)})`,
      action === "submit" ? "→ enviadas" : "→ devueltas a borrador",
    ].join(" "),
  );
}
