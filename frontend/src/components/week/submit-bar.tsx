"use client";

import { useState } from "react";

import { hoursText } from "@/lib/hours-input";

/** «Enviar seleccionadas», con confirmación en la página. */
export function SubmitBar({
  count,
  hours,
  onSubmit,
}: {
  count: number;
  hours: number;
  onSubmit: () => Promise<string | null>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ error?: string; ok?: string }>({});
  const what = `${count} ${count === 1 ? "imputación" : "imputaciones"} (${hoursText(hours)} h)`;

  async function send() {
    setSending(true);
    const error = await onSubmit();
    setSending(false);
    setConfirming(false);
    setMessage(error ? { error } : { ok: `Enviado: ${what}` });
  }

  return (
    <div className="submit-bar">
      {message.error && (
        <p role="alert" className="error">
          {message.error}
        </p>
      )}
      {message.ok && (
        <p role="status" aria-label="Resultado del envío" className="ok">
          {message.ok}
        </p>
      )}
      {confirming && count > 0 ? (
        <div role="group" aria-label="Confirmar envío" className="confirm-box">
          <p>
            ¿Enviar <strong>{what}</strong>? Después no podrás modificarlas; el resto sigue en
            borrador.
          </p>
          <button type="button" onClick={send} disabled={sending}>
            {sending ? "Enviando…" : "Sí, enviar"}
          </button>
          <button type="button" className="secondary" onClick={() => setConfirming(false)}>
            No
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={count === 0}
          onClick={() => {
            setMessage({});
            setConfirming(true);
          }}
        >
          Enviar seleccionadas ({count})
        </button>
      )}
    </div>
  );
}
