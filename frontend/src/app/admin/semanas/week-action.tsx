"use client";

import { useState, useTransition } from "react";

import { FormMessages } from "@/components/form-messages";
import { submitSummary } from "@/lib/submit";
import type { AdminWeek, FormState } from "@/lib/types";

import { reopenWeekAction, submitWeekForAction } from "./actions";

/** «Enviar semana» (pendiente) o «Devolver a borrador» (enviada), siempre con
 * confirmación en la página. */
export function WeekAction({ week }: { week: AdminWeek }) {
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const submitted = week.estado === "submitted";

  function run() {
    startTransition(async () => {
      const result = submitted
        ? await reopenWeekAction(week.user_id, week.week_start)
        : await submitWeekForAction(week.user_id, week.week_start);
      setState(result);
      if (result.ok) setConfirming(false);
    });
  }

  if (!confirming) {
    return (
      <>
        <button
          type="button"
          className={submitted ? "secondary" : undefined}
          onClick={() => setConfirming(true)}
        >
          {submitted ? "Devolver a borrador" : "Enviar semana"}
        </button>
        <FormMessages state={state} />
      </>
    );
  }
  // El objetivo semanal es la jornada diaria × 5.
  const summary = submitSummary(week.total, Number(week.objetivo) / 5);
  return (
    <div
      role="group"
      aria-label={submitted ? "Confirmar devolución" : "Confirmar envío"}
      className="confirm"
    >
      {submitted ? (
        <p>¿Devolver a borrador la semana de {week.user_nombre}?</p>
      ) : (
        <>
          <p>
            ¿Enviar la semana de {week.user_nombre} en su nombre?{" "}
            {summary.text.replace("Has imputado", "Ha imputado")}
          </p>
          {summary.warning && (
            <p className="warn">{summary.warning.replace("tu jornada", "su jornada")}</p>
          )}
        </>
      )}
      <div className="entry-actions">
        <button
          type="button"
          className={submitted ? "danger" : undefined}
          onClick={run}
          disabled={pending}
        >
          {submitted ? "Sí, devolver" : "Sí, enviar"}
        </button>
        <button type="button" className="secondary" onClick={() => setConfirming(false)}>
          No
        </button>
      </div>
      <FormMessages state={state.error ? state : {}} />
    </div>
  );
}
