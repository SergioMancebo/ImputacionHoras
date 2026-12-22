"use client";

import { useState, useTransition } from "react";

import { FormMessages } from "@/components/form-messages";
import { ESTADO_TEXT, hours2 } from "@/lib/summary";
import type { AdminEntry, FormState } from "@/lib/types";
import { dateText, formatDateTime } from "@/lib/week";

import { changeStatusAction } from "./actions";

type Action = "submit" | "reopen";

const sum = (entries: AdminEntry[]) => entries.reduce((total, e) => total + Number(e.hours), 0);

/** Imputaciones con casilla: se envían las que estén en borrador y se devuelven las
 * enviadas, siempre con confirmación en la página. */
export function SelectableEntries({
  entries,
  timeZone,
}: {
  entries: AdminEntry[];
  timeZone: string;
}) {
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  const chosen = entries.filter((e) => marked.has(e.id));
  const groups: Record<Action, AdminEntry[]> = {
    submit: chosen.filter((e) => e.status === "draft"),
    reopen: chosen.filter((e) => e.status === "submitted"),
  };

  function mark(ids: number[], on: boolean) {
    setConfirming(null);
    setMarked((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function run(action: Action) {
    const ids = groups[action].map((e) => e.id);
    startTransition(async () => {
      const result = await changeStatusAction(action, ids);
      setState(result);
      setConfirming(null);
      if (result.ok) mark(ids, false);
    });
  }

  const target = confirming && groups[confirming];
  if (entries.length === 0) {
    return (
      <>
        <p className="muted">No hay imputaciones con estos filtros.</p>
        <FormMessages state={state} />
      </>
    );
  }
  return (
    <>
      <div className="table-scroll card">
        <table className="table" aria-label="Imputaciones para enviar o devolver">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  className="pick"
                  aria-label="Seleccionar todas las de la página"
                  checked={chosen.length === entries.length}
                  ref={(box) => {
                    if (box) box.indeterminate = chosen.length > 0 && chosen.length < entries.length;
                  }}
                  onChange={(event) =>
                    mark(
                      entries.map((e) => e.id),
                      event.target.checked,
                    )
                  }
                />
              </th>
              <th>Fecha</th>
              <th>Usuario</th>
              <th>Proyecto / capítulo</th>
              <th>Partida</th>
              <th className="num">Horas</th>
              <th>Nota</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const name = `${e.user_nombre}, ${dateText(e.date)}, ${e.partida_codigo}`;
              return (
                <tr key={e.id} aria-label={name}>
                  <td>
                    <input
                      type="checkbox"
                      className="pick"
                      aria-label={`Seleccionar ${name}`}
                      checked={marked.has(e.id)}
                      onChange={(event) => mark([e.id], event.target.checked)}
                    />
                  </td>
                  <td>{dateText(e.date)}</td>
                  <td>{e.user_nombre}</td>
                  <td>
                    {e.project_nombre}
                    <br />
                    <span className="muted">
                      {e.chapter_codigo} · {e.chapter_descripcion}
                    </span>
                  </td>
                  <td>
                    {e.partida_codigo} · {e.partida_descripcion}
                  </td>
                  <td className="num">{hours2(e.hours)}</td>
                  <td>{e.description}</td>
                  <td>
                    <span className={`badge ${e.status}`}>{ESTADO_TEXT[e.status]}</span>
                    {e.submitted_at && (
                      <>
                        <br />
                        <small className="muted">
                          {formatDateTime(e.submitted_at, timeZone)}
                          {e.submitted_by_id !== e.user_id &&
                            e.submitted_by_nombre &&
                            ` por ${e.submitted_by_nombre} (admin)`}
                        </small>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="bulk-actions">
        {confirming && target && target.length > 0 ? (
          <div role="group" aria-label="Confirmar" className="confirm">
            <p>
              {confirming === "submit" ? "¿Enviar en nombre del empleado " : "¿Devolver a borrador "}
              <strong>
                {target.length} {target.length === 1 ? "imputación" : "imputaciones"} (
                {hours2(sum(target))})
              </strong>
              ?
            </p>
            <div className="entry-actions">
              <button type="button" onClick={() => run(confirming)} disabled={pending}>
                {confirming === "submit" ? "Sí, enviar" : "Sí, devolver"}
              </button>
              <button type="button" className="secondary" onClick={() => setConfirming(null)}>
                No
              </button>
            </div>
          </div>
        ) : (
          <div className="entry-actions">
            <button
              type="button"
              disabled={groups.submit.length === 0}
              onClick={() => setConfirming("submit")}
            >
              Enviar seleccionadas ({groups.submit.length})
            </button>
            <button
              type="button"
              className="secondary"
              disabled={groups.reopen.length === 0}
              onClick={() => setConfirming("reopen")}
            >
              Devolver a borrador ({groups.reopen.length})
            </button>
          </div>
        )}
        <FormMessages state={state} />
      </div>
    </>
  );
}
