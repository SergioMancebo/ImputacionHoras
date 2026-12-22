"use client";

import { type ReactNode, useState } from "react";

import { hours2, percentText } from "@/lib/summary";
import type { Consumption, ProjectConsumption } from "@/lib/types";

function Cells({ item }: { item: Consumption }) {
  const over = Number(item.restante) < 0;
  return (
    <>
      <td className="num">{hours2(item.estimadas)}</td>
      <td className="num">{hours2(item.consumidas)}</td>
      <td className="num">{hours2(item.consumidas_filtro)}</td>
      <td className={over ? "num warn" : "num"}>
        {hours2(item.restante)}
        {over && " ⚠"}
      </td>
      <td className="num">{percentText(item.porcentaje)}</td>
    </>
  );
}

function Toggle({
  open,
  onClick,
  children,
}: {
  open: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="toggle" aria-expanded={open} onClick={onClick}>
      <span aria-hidden="true">{open ? "▾" : "▸"}</span> {children}
    </button>
  );
}

const inactive = <span className="badge inactive-tag">inactivo</span>;

/** Consumidas frente a estimadas. Cada proyecto despliega sus capítulos y cada
 * capítulo, sus partidas: una obra puede tener cientos. */
export function ConsumptionTable({ projects }: { projects: ProjectConsumption[] }) {
  const [open, setOpen] = useState<Set<string>>(
    new Set(projects.length === 1 ? [`p${projects[0].project_id}`] : []),
  );
  const toggle = (key: string) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <section aria-label="Consumidas frente a estimadas" className="consumption">
      <h2>Consumidas frente a estimadas</h2>
      <p className="muted">
        «Consumidas» es el histórico de todas las fechas y usuarios; «En el filtro», solo lo
        que entra en los filtros de arriba. Restante = estimadas − consumidas (negativo y ⚠
        si se ha pasado). Sin estimación, el porcentaje es «—».
      </p>
      {projects.length === 0 ? (
        <p className="muted">No hay proyectos con estos filtros.</p>
      ) : (
        <div className="table-scroll card">
          <table
            className="table summary-table"
            aria-label="Horas por proyecto, capítulo y partida"
          >
            <thead>
              <tr>
                <th>Proyecto / capítulo / partida</th>
                <th className="num">Estimadas</th>
                <th className="num">Consumidas</th>
                <th className="num">En el filtro</th>
                <th className="num">Restante</th>
                <th className="num">% consumo</th>
              </tr>
            </thead>
            <tbody>
              {projects.flatMap((p) => {
                const projectKey = `p${p.project_id}`;
                const chapters = open.has(projectKey) ? p.chapters : [];
                return [
                  <tr key={projectKey} className="project-row">
                    <th scope="row">
                      <Toggle open={open.has(projectKey)} onClick={() => toggle(projectKey)}>
                        {p.project_nombre}
                      </Toggle>
                      {!p.project_activo && inactive}
                      <br />
                      <span className="muted">{p.cliente_departamento}</span>
                    </th>
                    <Cells item={p} />
                  </tr>,
                  ...chapters.flatMap((c) => {
                    const chapterKey = `c${c.chapter_id}`;
                    return [
                      <tr key={chapterKey} className="chapter-row">
                        <th scope="row">
                          <Toggle open={open.has(chapterKey)} onClick={() => toggle(chapterKey)}>
                            {c.chapter_codigo} · {c.chapter_descripcion}
                          </Toggle>
                          {!c.chapter_activo && inactive}
                        </th>
                        <Cells item={c} />
                      </tr>,
                      ...(open.has(chapterKey) ? c.partidas : []).map((t) => (
                        <tr key={`t${t.partida_id}`} className="partida-row">
                          <td>
                            {t.partida_codigo} · {t.partida_descripcion}
                            {!t.partida_activo && inactive}
                          </td>
                          <Cells item={t} />
                        </tr>
                      )),
                    ];
                  }),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
