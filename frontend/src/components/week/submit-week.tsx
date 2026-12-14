"use client";

import { useState, useTransition } from "react";

import { submitWeekAction } from "@/app/week-actions";
import { FormMessages } from "@/components/form-messages";
import { submitSummary } from "@/lib/submit";
import type { FormState } from "@/lib/types";

/** «Enviar semana» con confirmación en la página. Si la semana se queda por
 * debajo de la jornada lo avisa, pero deja enviar. */
export function SubmitWeek({
  monday,
  total,
  jornada,
}: {
  monday: string;
  total: string;
  jornada: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const summary = submitSummary(total, jornada);

  function submit() {
    startTransition(async () => {
      const result = await submitWeekAction(monday);
      setState(result);
      if (result.ok) setConfirming(false);
    });
  }

  return (
    <div className="card submit-week">
      {confirming ? (
        <div role="group" aria-label="Confirmar envío" className="confirm">
          <p>
            <strong>¿Enviar la semana?</strong> {summary.text}
          </p>
          {summary.warning && <p className="warn">{summary.warning}</p>}
          <p className="muted">
            Después ya no podrás imputar, editar ni borrar en ella, salvo que un
            administrador la devuelva a borrador.
          </p>
          <div className="entry-actions">
            <button type="button" onClick={submit} disabled={pending}>
              {pending ? "Enviando…" : "Sí, enviar"}
            </button>
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>
              No
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)}>
          Enviar semana
        </button>
      )}
      <FormMessages state={state.error ? state : {}} />
    </div>
  );
}
