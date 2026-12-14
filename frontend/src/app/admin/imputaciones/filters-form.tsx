"use client";

import Link from "next/link";
import { useState } from "react";

import type { EntryFilters } from "@/lib/entry-filters";
import type { Project, User } from "@/lib/types";
import { ESTADO_OPTIONS } from "@/lib/week-filters";

/** Filtros combinables. La tarea depende del proyecto elegido. Se envían por GET,
 * así quedan en la URL. */
export function FiltersForm({
  filters,
  users,
  projects,
}: {
  filters: EntryFilters;
  users: User[];
  projects: Project[];
}) {
  const [project, setProject] = useState(filters.proyecto ?? "");
  const tasks = projects.find((p) => String(p.id) === project)?.tasks ?? [];

  return (
    <form method="get" className="card filters" aria-label="Filtrar imputaciones">
      <label>
        Desde
        <input type="date" name="desde" defaultValue={filters.desde} required />
      </label>
      <label>
        Hasta
        <input type="date" name="hasta" defaultValue={filters.hasta} required />
      </label>
      <label>
        Usuario
        <select name="usuario" defaultValue={filters.usuario ?? ""}>
          <option value="">Todos</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre} ({u.email})
            </option>
          ))}
        </select>
      </label>
      <label>
        Proyecto
        <select name="proyecto" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">Todos</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
              {!p.activo && " (inactivo)"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tarea
        <select
          key={project}
          name="tarea"
          defaultValue={project === (filters.proyecto ?? "") ? (filters.tarea ?? "") : ""}
          disabled={!project}
        >
          <option value="">Todas</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
              {!t.activo && " (inactiva)"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Estado de la semana
        <select name="estado" defaultValue={filters.estado}>
          {ESTADO_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.value === "draft" ? "Borrador" : o.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">Filtrar</button>
      <Link href="/admin/imputaciones">Quitar filtros</Link>
    </form>
  );
}
