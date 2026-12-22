"use client";

import { FormMessages } from "@/components/form-messages";
import { useEditAction } from "@/components/use-edit-action";
import { formatHours } from "@/lib/format";
import type { Project } from "@/lib/types";

import { updateProjectAction } from "./actions";
import { AddChapterForm, ChapterSection } from "./chapter-section";

/** Un proyecto: sus datos editables, el total estimado y sus capítulos. */
export function ProjectDetail({ project }: { project: Project }) {
  const { state, onSubmit, pending } = useEditAction(
    updateProjectAction.bind(null, project.id),
  );
  const hasInactive = project.horas_estimadas_activas !== project.horas_estimadas_total;

  return (
    <section
      aria-label={project.nombre}
      className={`card project ${project.activo ? "" : "inactive"}`}
    >
      <header className="project-head">
        <h2>{project.nombre}</h2>
        <span className="muted">{project.cliente_departamento}</span>
        {!project.activo && <span className="badge">Inactivo</span>}
        <p className="total" aria-label="Total estimado">
          Estimado: <strong>{formatHours(project.horas_estimadas_total)}</strong>
          {hasInactive && (
            <span className="muted">
              {" "}
              (activas: {formatHours(project.horas_estimadas_activas)})
            </span>
          )}
        </p>
      </header>

      <form onSubmit={onSubmit} className="grid-form" aria-label="Datos del proyecto">
        <label>
          Nombre
          <input name="nombre" defaultValue={project.nombre} required maxLength={120} />
        </label>
        <label>
          Cliente o departamento
          <input
            name="cliente_departamento"
            defaultValue={project.cliente_departamento}
            required
            maxLength={120}
          />
        </label>
        <label>
          Estado
          <select name="activo" defaultValue={String(project.activo)}>
            <option value="true">Activo</option>
            <option value="false">Inactivo</option>
          </select>
        </label>
        <button type="submit" className="secondary" disabled={pending}>
          Guardar proyecto
        </button>
        <FormMessages state={state} />
      </form>

      <div>
        <h3>Capítulos ({project.chapters.length})</h3>
        {project.chapters.map((chapter) => (
          <ChapterSection key={chapter.id} chapter={chapter} />
        ))}
      </div>
      <AddChapterForm projectId={project.id} />
    </section>
  );
}
