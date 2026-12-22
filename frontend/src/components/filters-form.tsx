"use client";

import Link from "next/link";
import { useState } from "react";

import { ESTADO_OPTIONS, type EntryFilters, type Screen } from "@/lib/entry-filters";
import type { Project, User } from "@/lib/types";

/** Filtros combinables de Envíos e Imputaciones. El capítulo depende del proyecto
 * elegido y la partida, del capítulo. Se envían por GET, así quedan en la URL. */
export function FiltersForm({
  screen,
  filters,
  users,
  projects,
}: {
  screen: Screen;
  filters: EntryFilters;
  users: User[];
  projects: Project[];
}) {
  const [project, setProject] = useState(filters.proyecto ?? "");
  const [chapter, setChapter] = useState(filters.capitulo ?? "");
  const [partida, setPartida] = useState(filters.partida ?? "");
  const chapters = projects.find((p) => String(p.id) === project)?.chapters ?? [];
  const partidas = chapters.find((c) => String(c.id) === chapter)?.partidas ?? [];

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
              {u.nombre} ({u.email}){!u.activo && " — desactivado"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Proyecto
        <select
          name="proyecto"
          value={project}
          onChange={(e) => {
            setProject(e.target.value);
            setChapter("");
            setPartida("");
          }}
        >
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
        Capítulo
        <select
          name="capitulo"
          value={chapter}
          disabled={!project}
          onChange={(e) => {
            setChapter(e.target.value);
            setPartida("");
          }}
        >
          <option value="">Todos</option>
          {chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.codigo} · {c.descripcion}
              {!c.activo && " (inactivo)"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Partida
        <select
          name="partida"
          value={partida}
          disabled={!chapter}
          onChange={(e) => setPartida(e.target.value)}
        >
          <option value="">Todas</option>
          {partidas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.descripcion}
              {!p.activo && " (inactiva)"}
            </option>
          ))}
        </select>
      </label>
      <label>
        Estado
        <select name="estado" defaultValue={filters.estado}>
          {ESTADO_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">Filtrar</button>
      <Link href={screen}>Quitar filtros</Link>
    </form>
  );
}
