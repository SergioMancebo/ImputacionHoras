"use client";

import { useState, useTransition } from "react";

import { FormMessages } from "@/components/form-messages";
import type { FormState } from "@/lib/types";

import { reopenWeekAction } from "./actions";

/** «Devolver a borrador» con confirmación en la página. */
export function ReopenButton({
  userId,
  userName,
  monday,
}: {
  userId: number;
  userName: string;
  monday: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  function reopen() {
    startTransition(async () => {
      const result = await reopenWeekAction(userId, monday);
      setState(result);
      if (result.ok) setConfirming(false);
    });
  }

  if (!confirming) {
    return (
      <>
        <button type="button" className="secondary" onClick={() => setConfirming(true)}>
          Devolver a borrador
        </button>
        <FormMessages state={state} />
      </>
    );
  }
  return (
    <div role="group" aria-label="Confirmar devolución" className="entry-actions confirm">
      ¿Devolver a borrador la semana de {userName}?
      <button type="button" className="danger" onClick={reopen} disabled={pending}>
        Sí, devolver
      </button>
      <button type="button" className="secondary" onClick={() => setConfirming(false)}>
        No
      </button>
      <FormMessages state={state.error ? state : {}} />
    </div>
  );
}
