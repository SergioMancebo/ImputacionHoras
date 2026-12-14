"use client";

import { FormMessages } from "@/components/form-messages";
import { useEditAction } from "@/components/use-edit-action";
import { formatHours } from "@/lib/format";
import type { Project } from "@/lib/types";

import { updateProjectAction } from "./actions";
import { AddTaskForm, TaskRow } from "./task-forms";

/** Un proyecto: sus datos editables, el total estimado y sus tareas. */
export function ProjectCard({ project }: { project: Project }) {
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
        <h3>{project.nombre}</h3>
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
        <button type="submit" disabled={pending}>
          Guardar proyecto
        </button>
        <FormMessages state={state} />
      </form>

      <details open>
        <summary>Tareas ({project.tasks.length})</summary>
        {project.tasks.length > 0 && (
          <div className="table-scroll">
            <table className="table" aria-label={`Tareas de ${project.nombre}`}>
              <thead>
                <tr>
                  <th>Tarea</th>
                  <th>Horas estimadas</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {project.tasks.map((task) => (
                  <TaskRow key={task.id} task={task} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AddTaskForm projectId={project.id} />
      </details>
    </section>
  );
}
