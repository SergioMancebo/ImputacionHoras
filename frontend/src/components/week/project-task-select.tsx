"use client";

import { useState } from "react";

import type { CatalogProject } from "@/lib/types";

export type CurrentPair = {
  project_id: number;
  project_nombre: string;
  project_activo: boolean;
  task_id: number;
  task_nombre: string;
  task_activo: boolean;
};

/**
 * Proyecto y tarea. Solo se ofrecen los activos de /catalog; al editar, el par
 * actual se mantiene aunque ya esté inactivo (marcado como tal).
 */
export function ProjectTaskSelect({
  catalog,
  current,
  initialProject,
  initialTask,
  onChange,
}: {
  catalog: CatalogProject[];
  current?: CurrentPair;
  initialProject?: number;
  initialTask?: number;
  onChange?: (projectId: number, taskId: number) => void;
}) {
  const projects = catalog.map((p) => ({ id: p.id, nombre: p.nombre }));
  if (current && !projects.some((p) => p.id === current.project_id)) {
    projects.unshift({
      id: current.project_id,
      nombre: `${current.project_nombre} (inactivo)`,
    });
  }
  const firstProject = initialProject ?? current?.project_id ?? projects[0]?.id ?? 0;
  const [projectId, setProjectId] = useState(firstProject);

  const tasks = [...(catalog.find((p) => p.id === projectId)?.tasks ?? [])];
  if (current && projectId === current.project_id && !tasks.some((t) => t.id === current.task_id)) {
    const suffix = current.task_activo && current.project_activo ? "" : " (inactiva)";
    tasks.unshift({ id: current.task_id, nombre: `${current.task_nombre}${suffix}` });
  }
  const preferred = initialTask ?? current?.task_id;
  const [taskId, setTaskId] = useState(
    tasks.some((t) => t.id === preferred) ? preferred! : (tasks[0]?.id ?? 0),
  );
  const validTask = tasks.some((t) => t.id === taskId) ? taskId : (tasks[0]?.id ?? 0);

  return (
    <>
      <label>
        Proyecto
        <select
          name="project_id"
          value={projectId}
          required
          onChange={(e) => {
            const id = Number(e.target.value);
            const firstTask = catalog.find((p) => p.id === id)?.tasks[0]?.id ?? 0;
            setProjectId(id);
            setTaskId(firstTask);
            onChange?.(id, firstTask);
          }}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tarea
        <select
          name="task_id"
          value={validTask}
          required
          onChange={(e) => {
            setTaskId(Number(e.target.value));
            onChange?.(projectId, Number(e.target.value));
          }}
        >
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
