import { hours2 } from "@/lib/summary";
import type { ProjectHours, SummaryHours } from "@/lib/types";

function Cells({ item }: { item: SummaryHours }) {
  return (
    <>
      <td className="num">{hours2(item.hours)}</td>
      <td className="num">{hours2(item.enviadas)}</td>
      <td className="num">{hours2(item.borrador)}</td>
    </>
  );
}

function Inactive({ show }: { show: boolean }) {
  return show ? <span className="badge inactive-tag">inactivo</span> : null;
}

/** Horas por proyecto, capítulo y partida, separando enviadas y borrador. */
export function HoursTable({ projects, label }: { projects: ProjectHours[]; label: string }) {
  if (projects.length === 0) {
    return <p className="muted">Sin imputaciones.</p>;
  }
  return (
    <div className="table-scroll">
      <table className="table summary-table" aria-label={label}>
        <thead>
          <tr>
            <th>Proyecto / capítulo / partida</th>
            <th className="num">Horas</th>
            <th className="num">Enviadas</th>
            <th className="num">Borrador</th>
          </tr>
        </thead>
        <tbody>
          {projects.flatMap((project) => [
            <tr key={`p${project.project_id}`} className="project-row">
              <th scope="row">
                {project.project_nombre}
                <Inactive show={!project.project_activo} />
              </th>
              <Cells item={project} />
            </tr>,
            ...project.chapters.flatMap((chapter) => [
              <tr key={`c${chapter.chapter_id}`} className="chapter-row">
                <th scope="row">
                  {chapter.chapter_codigo} · {chapter.chapter_descripcion}
                  <Inactive show={!chapter.chapter_activo} />
                </th>
                <Cells item={chapter} />
              </tr>,
              ...chapter.partidas.map((partida) => (
                <tr key={`t${partida.partida_id}`} className="partida-row">
                  <td>
                    {partida.partida_codigo} · {partida.partida_descripcion}
                    <Inactive show={!partida.partida_activo} />
                  </td>
                  <Cells item={partida} />
                </tr>
              )),
            ]),
          ])}
        </tbody>
      </table>
    </div>
  );
}
