"use client";

import "./matrix.css";
import "./week.css";

import { type KeyboardEvent, useCallback, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { hoursText } from "@/lib/hours-input";
import { weeklyTarget } from "@/lib/jornada";
import {
  buildGroups,
  cellKey,
  flattenCatalog,
  isDraft,
  partidaRowKey,
  rowHours,
  sumHours,
  weekState,
  type MatrixRow,
} from "@/lib/matrix";
import type { CatalogProject, PartidaRef, TimeEntry, Week } from "@/lib/types";
import { dayLabel, dayParts, weekDays } from "@/lib/week";

import { CellPanel } from "./cell-panel";
import { CheckBox } from "./check-box";
import { DayPills, dayInfo } from "./day-pills";
import { besideStyle } from "./floating";
import { GroupRows, OtherRows } from "./matrix-rows";
import { SubmitBar } from "./submit-bar";
import { type WeekEntries, useWeekEntries } from "./use-week-entries";
import { WeekNav } from "./week-nav";

/** Lo que comparten las filas y celdas de la matriz. */
export type MatrixUi = {
  week: WeekEntries;
  days: string[];
  projects: CatalogProject[];
  /** Partidas activas que todavía no tienen fila. */
  free: PartidaRef[];
  selected: Set<number>;
  toggle: (ids: number[]) => void;
  setDay: (day: number) => void;
  dayClass: (day: number) => string;
  moveFrom: (event: KeyboardEvent<HTMLInputElement>) => void;
  openPanel: (row: MatrixRow, date: string) => void;
  showNote: (cell: Element, entries: TimeEntry[], waiting?: string) => void;
  hideNote: () => void;
  choose: (rowKey: string, partida: PartidaRef, from?: PartidaRef) => void;
};

type Hover = { anchor: DOMRect; notes: { hours: string; text: string }[] };
type Panel = { partidaId: number; date: string; anchor: DOMRect };

export function WeekMatrix({ week: data, catalog }: { week: Week; catalog: CatalogProject[] }) {
  const week = useWeekEntries(data);
  const days = weekDays(data.week_start);
  const jornada = Number(data.jornada_diaria);
  const tableId = useId();
  const [day, setDay] = useState(Math.max(0, days.indexOf(data.hoy)));
  const [wholeWeek, setWholeWeek] = useState(false);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [hover, setHover] = useState<Hover | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);

  const all = useMemo(() => flattenCatalog(catalog), [catalog]);
  const groups = buildGroups(week.entries, week.added);
  const rows = groups.flatMap((g) => g.rows);
  const used = new Set(rows.map((r) => r.partida.partida_id));
  const drafts = week.entries.filter(isDraft);
  const chosen = drafts.filter((e) => marked.has(e.id));
  const totals = days.map((date) =>
    rows.reduce((sum, row) => sum + rowHours(row, date, week.texts), 0),
  );
  const weekTotal = totals.reduce((a, b) => a + b, 0);

  const cellInput = useCallback(
    (key: string) =>
      document
        .getElementById(tableId)
        ?.querySelector<HTMLInputElement>(`[data-cell="${key}"]`),
    [tableId],
  );

  /** En móvil solo se ve un día: hay que enseñarlo antes de enfocar su celda. */
  function focusCell(input: HTMLInputElement | null | undefined) {
    if (!input) return;
    setDay(Number(input.dataset.day));
    requestAnimationFrame(() => input.focus());
  }

  /** Enter y flechas. Con Enter, al acabar la columna se salta al día de al lado. */
  function moveFrom(event: KeyboardEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const from = Number(input.dataset.day);
    const whole =
      input.readOnly || (input.selectionStart === 0 && input.selectionEnd === input.value.length);
    const back = event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey);
    const column = (d: number) => [
      ...(input
        .closest("table")
        ?.querySelectorAll<HTMLInputElement>(`[data-day="${d}"]:not(:disabled)`) ?? []),
    ];
    let target: HTMLInputElement | undefined;
    if (event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = back ? -1 : 1;
      const cells = column(from);
      target = cells[cells.indexOf(input) + step];
      if (!target && event.key === "Enter") target = column(from + step).at(back ? -1 : 0);
    } else if (whole && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
      const step = event.key === "ArrowRight" ? 1 : -1;
      const inRow = [
        ...(input.closest("tr")?.querySelectorAll<HTMLInputElement>("[data-day]:not(:disabled)") ??
          []),
      ];
      target = inRow[inRow.indexOf(input) + step];
    } else {
      return;
    }
    event.preventDefault();
    focusCell(target);
  }

  /** Abre el detalle cuando acaba de guardarse lo que hubiera escrito en la celda. */
  async function openPanel(row: MatrixRow, date: string) {
    const key = cellKey(row.key, date);
    setHover(null);
    week.commitCell(row.partida.partida_id, date);
    await week.idle();
    const cell = cellInput(key)?.closest("td");
    if (!cell) return;
    setPanel({
      partidaId: row.partida.partida_id,
      date,
      anchor: cell.getBoundingClientRect(),
    });
  }

  const closePanel = useCallback(
    (refocus: boolean) => {
      setPanel(null);
      if (!refocus || !panel) return;
      cellInput(cellKey(partidaRowKey(panel.partidaId), panel.date))?.focus();
    },
    [panel, cellInput],
  );

  function choose(rowKey: string, partida: PartidaRef, from?: PartidaRef) {
    week.choosePartida(rowKey, partida, days, from);
    requestAnimationFrame(() => {
      // Si se ha elegido saliendo hacia una celda de la fila, se sigue en ese día.
      const active = document.activeElement;
      const left = active instanceof HTMLInputElement ? active.dataset : {};
      if (active !== document.body && left.cell === undefined && !active?.closest(".partida")) {
        return;
      }
      if (left.cell !== undefined && !left.cell.startsWith(`${rowKey}|`)) return;
      const phone = window.matchMedia("(max-width: 767px)").matches;
      const target = left.day !== undefined ? Number(left.day) : phone ? day : 0;
      focusCell(cellInput(cellKey(partidaRowKey(partida.partida_id), days[target])));
    });
  }

  function toggle(ids: number[]) {
    setMarked((previous) => {
      const next = new Set(previous);
      const mark = !ids.every((id) => next.has(id));
      for (const id of ids) {
        if (mark) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function showNote(cell: Element, entries: TimeEntry[], waiting?: string) {
    const notes = entries
      .filter((e) => e.description)
      .map((e) => ({ hours: `${hoursText(Number(e.hours))} h`, text: e.description }));
    if (waiting) notes.push({ hours: "Sin horas", text: waiting });
    setHover({ anchor: cell.getBoundingClientRect(), notes });
  }

  const ui: MatrixUi = {
    week,
    days,
    projects: catalog,
    free: all.filter((p) => !used.has(p.partida_id)),
    selected: new Set(chosen.map((e) => e.id)),
    toggle,
    setDay,
    dayClass: (d) =>
      [
        "day-cell",
        d > 4 && "weekend",
        days[d] === data.hoy && "today",
        d === day && "active",
      ]
        .filter(Boolean)
        .join(" "),
    moveFrom,
    openPanel: (row, date) => void openPanel(row, date),
    showNote,
    hideNote: () => setHover(null),
    choose,
  };

  const problems = Object.entries(week.errors).map(([key, error]) => {
    const [rowKey, date] = key.split("|");
    const row = rows.find((r) => r.key === rowKey);
    const written = week.texts[key];
    return `${row ? row.partida.partida_codigo : "Fila sin partida"}, ${dayLabel(date)}: ${
      written ? `«${written}» ` : ""
    }${error}`;
  });
  const status = week.pending
    ? "Guardando…"
    : problems.length > 0
      ? `⚠ ${problems.length} sin guardar`
      : week.saved
        ? "✓ Guardado"
        : "";
  const panelRow = panel && rows.find((r) => r.partida.partida_id === panel.partidaId);

  return (
    <div className={wholeWeek ? "week view-week" : "week view-day"}>
      <WeekNav
        monday={data.week_start}
        today={data.hoy}
        estado={weekState(week.entries)}
        wholeWeek={wholeWeek}
        onToggleView={() => setWholeWeek(!wholeWeek)}
      />
      <DayPills
        days={days}
        totals={totals}
        jornada={jornada}
        today={data.hoy}
        active={day}
        onPick={setDay}
      />
      <div className="matrix-box" onScroll={() => setHover(null)}>
        <table id={tableId} className="matrix" aria-label="Matriz semanal de horas">
          <thead>
            <tr>
              <th scope="col" className="sticky">
                <div className="group-name">
                  <span className="row-pick">
                    {drafts.length > 0 && (
                      <CheckBox
                        ids={drafts.map((e) => e.id)}
                        selected={ui.selected}
                        onToggle={toggle}
                        label="Seleccionar todos los borradores de la semana"
                      />
                    )}
                  </span>
                  Partida y capítulo
                </div>
              </th>
              {days.map((date, d) => {
                const { name, short } = dayParts(date);
                return (
                  <th key={date} scope="col" className={ui.dayClass(d)}>
                    <span className="capitalize">{name.slice(0, 3)}</span>
                    <small>
                      {short}
                      {date === data.hoy && " hoy"}
                    </small>
                  </th>
                );
              })}
              <th scope="col" className="total">
                Total
              </th>
            </tr>
          </thead>
          {groups.map((group) => (
            <GroupRows key={group.projectId} ui={ui} group={group} />
          ))}
          {ui.free.length > 0 && (
            <OtherRows ui={ui} title={groups.length > 0 ? "Otro proyecto" : "Filas nuevas"} />
          )}
          <tfoot>
            <tr>
              <th scope="row" className="sticky">
                Total diario
                <small>jornada {hoursText(jornada)} h</small>
              </th>
              {days.map((date, d) => {
                const info = dayInfo(totals[d], jornada, d > 4, date > data.hoy);
                const gap = totals[d] - jornada;
                return (
                  <td
                    key={date}
                    className={`${ui.dayClass(d)} ${info.status}`}
                    aria-label={`Total ${dayLabel(date)}`}
                  >
                    {hoursText(totals[d])}
                    <small>
                      {info.status === "excedido"
                        ? `⚠ +${hoursText(gap)}`
                        : info.status === "parcial"
                          ? `◐ −${hoursText(-gap)}`
                          : info.icon}
                    </small>
                  </td>
                );
              })}
              <td className="total" aria-label="Total semanal">
                {hoursText(weekTotal)}
                <small>/ {hoursText(weeklyTarget(jornada))}</small>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="matrix-foot">
        <div className="muted">
          <p className="only-desktop">
            <b>Tab</b> día siguiente · <b>Enter</b> línea siguiente · <b>Flechas</b> moverse ·{" "}
            <b>F2</b> nota y detalle · <b>Espacio</b> seleccionar
          </p>
          <p>
            <span className="dot" /> Celda con nota: pasa el ratón para leerla; haz clic en el
            punto para escribirla o añadir otra imputación.
          </p>
        </div>
        <p role="status" aria-label="Guardado" className="save-status">
          {status}
        </p>
        <SubmitBar
          count={chosen.length}
          hours={sumHours(chosen)}
          onSubmit={() => week.submit(chosen.map((e) => e.id))}
        />
      </div>
      {/* Debajo del todo: si apareciera encima, movería el botón al ir a pulsarlo. */}
      {problems.length > 0 && (
        <ul className="problems" aria-label="Celdas sin guardar">
          {problems.map((problem) => (
            <li key={problem}>⚠ {problem}</li>
          ))}
        </ul>
      )}
      {hover &&
        !panel &&
        createPortal(
          <div role="tooltip" className="floating tooltip" style={besideStyle(hover.anchor, 260)}>
            {hover.notes.map((note, i) => (
              <p key={i}>
                <b>{note.hours}</b> {note.text}
              </p>
            ))}
          </div>,
          document.body,
        )}
      {panel && panelRow && (
        <CellPanel
          key={cellKey(panelRow.key, panel.date)}
          ui={ui}
          row={panelRow}
          date={panel.date}
          anchor={panel.anchor}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
