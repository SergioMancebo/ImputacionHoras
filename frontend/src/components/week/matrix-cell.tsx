"use client";

import type { KeyboardEvent } from "react";

import { hoursText } from "@/lib/hours-input";
import { cellKey, cellMode, isDraft, sumHours, type MatrixRow } from "@/lib/matrix";
import { dayLabel } from "@/lib/week";

import { CheckBox, Padlock } from "./check-box";
import type { MatrixUi } from "./week-matrix";

/** Una fila de la matriz: con partida o todavía vacía. */
export type RowRef = { key: string; name: string; row?: MatrixRow };

export function MatrixCell({
  ui,
  target,
  date,
  day,
}: {
  ui: MatrixUi;
  target: RowRef;
  date: string;
  day: number;
}) {
  const { week } = ui;
  const { row } = target;
  const key = cellKey(target.key, date);
  const entries = row ? row.entries.filter((e) => e.date === date) : [];
  const mode = row ? cellMode(entries, row.active) : "edit";
  const editable = mode === "edit";
  const drafts = entries.filter(isDraft).map((e) => e.id);
  const notes = [...entries.map((e) => e.description), week.notes[key]].filter(Boolean);
  const error = week.errors[key];
  const saved = entries.length > 0 ? hoursText(sumHours(entries)) : "";
  const label = [
    `${target.name}, ${dayLabel(date)}`,
    mode === "locked" && "enviada, bloqueada",
    entries.length > 1 && `${entries.length} imputaciones`,
    notes.length > 0 && `nota: ${notes.join("; ")}`,
  ]
    .filter(Boolean)
    .join(", ");

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "F2" && row) {
      event.preventDefault();
      ui.openPanel(row, date);
    } else if (event.key === " ") {
      event.preventDefault();
      if (drafts.length > 0) ui.toggle(drafts);
    } else {
      ui.moveFrom(event);
    }
  }

  const classes = ["cell", mode, notes.length > 0 && "with-note", drafts.length > 0 && "has-draft"];
  return (
    <td className={ui.dayClass(day)}>
      <div
        className={classes.filter(Boolean).join(" ")}
        onMouseEnter={(event) =>
          notes.length > 0 && ui.showNote(event.currentTarget, entries, week.notes[key])
        }
        onMouseLeave={ui.hideNote}
      >
        <input
          data-cell={key}
          data-day={day}
          inputMode="decimal"
          autoComplete="off"
          placeholder="·"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          value={week.texts[key] ?? saved}
          disabled={mode === "off"}
          readOnly={!editable}
          tabIndex={mode === "locked" ? -1 : undefined}
          onFocus={(event) => {
            if (editable) event.currentTarget.select();
            ui.setDay(day);
          }}
          onChange={(event) => week.setText(key, event.target.value)}
          onClick={() => !editable && row && ui.openPanel(row, date)}
          onBlur={() => (row ? week.commitCell(row.partida.partida_id, date) : week.checkBlankCell(key))}
          onKeyDown={onKeyDown}
        />
        {error && (
          <span className="cell-error" title={error}>
            ⚠ {error}
          </span>
        )}
        {mode === "locked" && <Padlock />}
        {drafts.length > 0 && (
          <CheckBox
            ids={drafts}
            selected={ui.selected}
            onToggle={ui.toggle}
            tabbable={false}
            label={`Seleccionar ${target.name}, ${dayLabel(date)}`}
          />
        )}
        {entries.length > 1 && (
          <span className="count" aria-hidden="true">
            ×{entries.length}
          </span>
        )}
        {row && mode !== "off" && (
          <button
            type="button"
            className="note-dot"
            tabIndex={-1}
            aria-label={`Detalle y nota de ${target.name}, ${dayLabel(date)}`}
            onClick={() => ui.openPanel(row, date)}
          />
        )}
      </div>
    </td>
  );
}
