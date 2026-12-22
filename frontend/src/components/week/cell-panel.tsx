"use client";

import { type FocusEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { hoursText, parseHours } from "@/lib/hours-input";
import { cellKey, isDraft, type MatrixRow } from "@/lib/matrix";
import type { TimeEntry } from "@/lib/types";
import { dayLabel } from "@/lib/week";

import { CheckBox, Padlock } from "./check-box";
import { besideStyle } from "./floating";
import type { MatrixUi } from "./week-matrix";

const leaves = (event: FocusEvent<HTMLElement>) =>
  !event.currentTarget.contains(event.relatedTarget);

/** Una imputación ya guardada: horas y nota, que se guardan al salir del campo. */
function EntryLine({ ui, entry, number }: { ui: MatrixUi; entry: TimeEntry; number: number }) {
  const [hours, setHours] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const locked = !isDraft(entry);

  async function saveHours() {
    if (hours === null) return;
    const parsed = parseHours(hours);
    if (!parsed.ok || parsed.hours === null) {
      return setError(parsed.ok ? "Pon las horas o borra la imputación" : parsed.error);
    }
    const failed =
      parsed.hours === Number(entry.hours)
        ? null
        : await ui.week.updateEntry(entry.id, { hours: parsed.hours });
    setError(failed);
    if (!failed) setHours(null);
  }

  async function saveNote() {
    if (note === null) return;
    const failed =
      note.trim() === entry.description
        ? null
        : await ui.week.updateEntry(entry.id, { description: note.trim() });
    setError(failed);
    if (!failed) setNote(null);
  }

  return (
    <li aria-label={`Imputación ${number}`}>
      <div className="panel-line">
        {locked ? (
          <Padlock />
        ) : (
          <CheckBox
            ids={[entry.id]}
            selected={ui.selected}
            onToggle={ui.toggle}
            label={`Seleccionar la imputación ${number}`}
          />
        )}
        <input
          className="panel-hours"
          aria-label={`Horas de la imputación ${number}`}
          aria-invalid={error && hours !== null ? true : undefined}
          inputMode="decimal"
          autoComplete="off"
          readOnly={locked}
          value={hours ?? hoursText(Number(entry.hours))}
          onChange={(event) => setHours(event.target.value)}
          onBlur={saveHours}
        />
        <textarea
          rows={2}
          aria-label={`Nota de la imputación ${number}`}
          placeholder={locked ? "Sin nota" : "Nota"}
          readOnly={locked}
          data-first={number === 1 ? "" : undefined}
          value={note ?? entry.description}
          onChange={(event) => setNote(event.target.value)}
          onBlur={saveNote}
        />
        {!locked && (
          <button
            type="button"
            className={asking ? "danger small" : "link small"}
            onBlur={() => setAsking(false)}
            onClick={async () => {
              if (!asking) return setAsking(true);
              setError(await ui.week.removeEntry(entry));
            }}
          >
            {asking ? "¿Borrar?" : "Borrar"}
          </button>
        )}
      </div>
      {locked && <p className="muted">Enviada: no se puede modificar.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </li>
  );
}

/** Otra imputación en la misma celda. Se guarda al salir de la línea. */
function NewLine({ ui, row, date }: { ui: MatrixUi; row: MatrixRow; date: string }) {
  const key = cellKey(row.key, date);
  const [hours, setHours] = useState("");
  const note = ui.week.notes[key] ?? "";
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  async function save() {
    if (busy.current) return;
    const parsed = parseHours(hours);
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.hours === null) return setError(null);
    busy.current = true;
    const failed = await ui.week.addEntry(row.partida.partida_id, date, parsed.hours, note.trim());
    busy.current = false;
    setError(failed);
    if (failed) return;
    setHours("");
    ui.week.setNote(key, "");
  }

  return (
    <div
      role="group"
      aria-label="Añadir imputación"
      className="panel-new"
      onBlur={(event) => leaves(event) && void save()}
    >
      <div className="panel-line">
        <span className="plus" aria-hidden="true">
          +
        </span>
        <input
          className="panel-hours"
          aria-label="Horas de la imputación nueva"
          aria-invalid={error ? true : undefined}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Horas"
          data-first=""
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void save()}
        />
        <textarea
          rows={2}
          aria-label="Nota de la imputación nueva"
          placeholder="Nota (opcional)"
          value={note}
          onChange={(event) => ui.week.setNote(key, event.target.value)}
        />
        <button type="button" className="secondary small" onClick={() => void save()}>
          Añadir
        </button>
      </div>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        note && !hours && <p className="muted">La nota se guardará al poner las horas.</p>
      )}
    </div>
  );
}

/** Detalle de una celda: todas sus imputaciones, sus notas y una línea para otra. */
export function CellPanel({
  ui,
  row,
  date,
  anchor,
  onClose,
}: {
  ui: MatrixUi;
  row: MatrixRow;
  date: string;
  anchor: DOMRect;
  onClose: (refocus: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const entries = row.entries.filter((e) => e.date === date);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!(event.target instanceof Node) || box.current?.contains(event.target)) return;
      // Salir del campo antes de cerrar guarda lo que se estuviera escribiendo.
      if (box.current?.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
      onClose(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose]);

  const title = `${row.partida.partida_codigo} · ${dayLabel(date)}`;
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={`Imputaciones de ${title}`}
      className="floating panel"
      style={besideStyle(anchor, 420)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        (document.activeElement as HTMLElement | null)?.blur();
        onClose(true);
      }}
    >
      <header>
        <strong>{title}</strong>
        <button
          type="button"
          className="link"
          aria-label="Cerrar el detalle"
          onClick={() => onClose(true)}
        >
          ✕
        </button>
      </header>
      {entries.length > 0 && (
        <ul>
          {entries.map((entry, i) => (
            <EntryLine key={entry.id} ui={ui} entry={entry} number={i + 1} />
          ))}
        </ul>
      )}
      {row.active && <NewLine ui={ui} row={row} date={date} />}
      <p className="muted panel-help">Se guarda al salir de cada campo. Esc para volver.</p>
    </div>,
    document.body,
  );
}
