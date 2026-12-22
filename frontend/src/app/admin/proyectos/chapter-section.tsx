"use client";

import { useActionState, useState } from "react";

import { FormMessages } from "@/components/form-messages";
import { useEditAction } from "@/components/use-edit-action";
import { formatHours } from "@/lib/format";
import type { Chapter, FormState } from "@/lib/types";

import { createChapterAction, updateChapterAction } from "./actions";
import { AddPartidaForm, PartidaRow } from "./partida-forms";

function ChapterForm({ chapter }: { chapter: Chapter }) {
  const { state, onSubmit, pending } = useEditAction(updateChapterAction.bind(null, chapter.id));
  return (
    <form onSubmit={onSubmit} className="grid-form" aria-label="Datos del capítulo">
      <label>
        Código
        <input name="codigo" defaultValue={chapter.codigo} required maxLength={20} />
      </label>
      <label>
        Descripción
        <input name="descripcion" defaultValue={chapter.descripcion} required maxLength={200} />
      </label>
      <label>
        Estado
        <select name="activo" defaultValue={String(chapter.activo)}>
          <option value="true">Activo</option>
          <option value="false">Inactivo</option>
        </select>
      </label>
      <button type="submit" className="secondary" disabled={pending}>
        Guardar capítulo
      </button>
      <FormMessages state={state} />
    </form>
  );
}

/** Un capítulo plegado; al abrirlo se editan sus datos y sus partidas. */
export function ChapterSection({ chapter }: { chapter: Chapter }) {
  const [open, setOpen] = useState(false);
  const name = `${chapter.codigo} · ${chapter.descripcion}`;
  const count = chapter.partidas.length;
  return (
    <section aria-label={name} className="chapter">
      <div className="chapter-head">
        <h4>
          <button
            type="button"
            className="toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true">{open ? "▾" : "▸"}</span> {name}
          </button>
        </h4>
        {!chapter.activo && <span className="badge">Inactivo</span>}
        <span className="muted">
          {count} {count === 1 ? "partida" : "partidas"} · estimado{" "}
          {formatHours(chapter.horas_estimadas_total)}
        </span>
      </div>
      {open && (
        <div className="chapter-body">
          <ChapterForm chapter={chapter} />
          {count > 0 && (
            <div className="table-scroll">
              <table className="table" aria-label={`Partidas de ${name}`}>
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Descripción</th>
                    <th>Horas estimadas</th>
                    <th>Estado</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {chapter.partidas.map((partida) => (
                    <PartidaRow key={partida.id} partida={partida} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <AddPartidaForm chapterId={chapter.id} />
        </div>
      )}
    </section>
  );
}

export function AddChapterForm({ projectId }: { projectId: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createChapterAction.bind(null, projectId),
    {},
  );
  return (
    <form action={action} className="grid-form" aria-label="Nuevo capítulo">
      <label>
        Código del nuevo capítulo
        <input name="codigo" required maxLength={20} />
      </label>
      <label>
        Descripción
        <input name="descripcion" required maxLength={200} />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Añadiendo…" : "Añadir capítulo"}
      </button>
      <FormMessages state={state} />
    </form>
  );
}
