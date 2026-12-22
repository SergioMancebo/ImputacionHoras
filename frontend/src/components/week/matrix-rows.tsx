"use client";

import { useState } from "react";

import { hoursText } from "@/lib/hours-input";
import { cellKey, isDraft, rowHours, type MatrixGroup, type MatrixRow } from "@/lib/matrix";

import { CheckBox } from "./check-box";
import { MatrixCell } from "./matrix-cell";
import { PartidaPicker } from "./partida-picker";
import type { MatrixUi } from "./week-matrix";

const total = (hours: number) => (hours ? hoursText(hours) : "–");

const rowDayHours = (ui: MatrixUi, row: MatrixRow, date: string) =>
  rowHours(row, date, ui.week.texts);

function PartidaRow({ ui, row }: { ui: MatrixUi; row: MatrixRow }) {
  const { partida } = row;
  const drafts = row.entries.filter(isDraft).map((e) => e.id);
  const fixed = drafts.length < row.entries.length;
  const name = `${partida.partida_codigo} ${partida.partida_descripcion}`;
  return (
    <tr aria-label={name}>
      <th scope="row" className="sticky">
        <div className="partida">
          <span className="row-pick">
            {drafts.length > 0 && (
              <CheckBox
                ids={drafts}
                selected={ui.selected}
                onToggle={ui.toggle}
                label={`Seleccionar la fila ${name}`}
              />
            )}
          </span>
          {fixed ? (
            <span className="code">{partida.partida_codigo}</span>
          ) : (
            <PartidaPicker
              options={ui.free.filter((p) => p.project_id === partida.project_id)}
              current={partida}
              label={`Cambiar la partida ${name}`}
              onChoose={(p) => ui.choose(row.key, p, partida)}
            />
          )}
          <span className="description" title={name}>
            <span>
              {partida.partida_descripcion}
              {!row.active && <span className="badge inactive-tag">inactiva</span>}
            </span>
            <small>
              {partida.chapter_codigo} · {partida.chapter_descripcion}
            </small>
          </span>
        </div>
      </th>
      {ui.days.map((date, day) => (
        <MatrixCell key={date} ui={ui} target={{ key: row.key, name, row }} date={date} day={day} />
      ))}
      <td className="total">
        {total(ui.days.reduce((sum, date) => sum + rowDayHours(ui, row, date), 0))}
      </td>
    </tr>
  );
}

/** Fila vacía: se elige la partida y las horas ya escritas se guardan en ella. */
function BlankRow({
  ui,
  rowKey,
  project,
  number,
}: {
  ui: MatrixUi;
  rowKey: string;
  project?: { id: number; nombre: string };
  number: number;
}) {
  const [chosen, setChosen] = useState("");
  const projectId = project ? String(project.id) : chosen;
  const options = projectId
    ? ui.free.filter((p) => String(p.project_id) === projectId)
    : ui.free;
  const name = project ? `Fila nueva de ${project.nombre}` : `Fila nueva ${number}`;
  const waiting = ui.days.some((date) => ui.week.texts[cellKey(rowKey, date)]);
  return (
    <tr aria-label={name} className="blank">
      <td className="sticky">
        <div className="partida">
          <span className="row-pick" />
          {!project && (
            <select
              aria-label={`Proyecto de ${name}`}
              value={chosen}
              onChange={(event) => setChosen(event.target.value)}
            >
              <option value="">Proyecto</option>
              {ui.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          )}
          <PartidaPicker
            options={options}
            label={`Partida de ${name}`}
            onChoose={(p) => {
              setChosen("");
              ui.choose(rowKey, p);
            }}
          />
          <span className={waiting ? "hint warn-soft" : "hint"}>
            {waiting ? "Elige la partida para guardar estas horas" : "Elige o busca la partida"}
          </span>
        </div>
      </td>
      {ui.days.map((date, day) => (
        <MatrixCell key={date} ui={ui} target={{ key: rowKey, name }} date={date} day={day} />
      ))}
      <td className="total">–</td>
    </tr>
  );
}

export function GroupRows({ ui, group }: { ui: MatrixUi; group: MatrixGroup }) {
  const drafts = group.rows.flatMap((r) => r.entries.filter(isDraft).map((e) => e.id));
  const byDay = ui.days.map((date) =>
    group.rows.reduce((sum, row) => sum + rowDayHours(ui, row, date), 0),
  );
  const canAdd = ui.free.some((p) => p.project_id === group.projectId);
  return (
    <tbody aria-label={group.nombre}>
      <tr className="group">
        <th scope="rowgroup" className="sticky">
          <div className="group-name">
            <span className="row-pick">
              {drafts.length > 0 && (
                <CheckBox
                  ids={drafts}
                  selected={ui.selected}
                  onToggle={ui.toggle}
                  label={`Seleccionar todo ${group.nombre}`}
                />
              )}
            </span>
            {group.nombre}
          </div>
        </th>
        {byDay.map((hours, day) => (
          <td key={day} className={ui.dayClass(day)}>
            {hours ? hoursText(hours) : ""}
          </td>
        ))}
        <td className="total" aria-label={`Subtotal ${group.nombre}`}>
          {total(byDay.reduce((a, b) => a + b, 0))}
        </td>
      </tr>
      {group.rows.map((row) => (
        <PartidaRow key={row.key} ui={ui} row={row} />
      ))}
      {canAdd && (
        <BlankRow
          ui={ui}
          rowKey={`n${group.projectId}`}
          project={{ id: group.projectId, nombre: group.nombre }}
          number={1}
        />
      )}
    </tbody>
  );
}

/** Filas vacías para imputar en un proyecto que todavía no está en la semana. */
export function OtherRows({ ui, title }: { ui: MatrixUi; title: string }) {
  return (
    <tbody aria-label={title}>
      <tr className="group">
        <th scope="rowgroup" className="sticky">
          <div className="group-name">
            <span className="row-pick" />
            {title}
          </div>
        </th>
        {ui.days.map((date, day) => (
          <td key={date} className={ui.dayClass(day)} />
        ))}
        <td className="total" />
      </tr>
      {[1, 2, 3].map((n) => (
        <BlankRow key={n} ui={ui} rowKey={`x${n}`} number={n} />
      ))}
    </tbody>
  );
}
