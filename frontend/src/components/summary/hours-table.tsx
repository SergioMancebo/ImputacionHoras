import { hours2 } from "@/lib/summary";
import type { ProjectHours } from "@/lib/types";

/** Horas por proyecto y, debajo de cada uno, por tarea. */
export function HoursTable({ projects, label }: { projects: ProjectHours[]; label: string }) {
  if (projects.length === 0) {
    return <p className="muted">Sin imputaciones.</p>;
  }
  return (
    <div className="table-scroll">
      <table className="table summary-table" aria-label={label}>
        <thead>
          <tr>
            <th>Proyecto / tarea</th>
            <th className="num">Horas</th>
          </tr>
        </thead>
        <tbody>
          {projects.flatMap((project) => [
            <tr key={`p${project.project_id}`} className="project-row">
              <th scope="row">
                {project.project_nombre}
                {!project.project_activo && <span className="badge inactive-tag">inactivo</span>}
              </th>
              <td className="num">{hours2(project.hours)}</td>
            </tr>,
            ...project.tasks.map((task) => (
              <tr key={`t${task.task_id}`} className="task-row">
                <td>
                  {task.task_nombre}
                  {!task.task_activo && <span className="badge inactive-tag">inactivo</span>}
                </td>
                <td className="num">{hours2(task.hours)}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}
