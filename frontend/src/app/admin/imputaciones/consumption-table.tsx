import { hours2, percentText } from "@/lib/summary";
import type { ProjectConsumption } from "@/lib/types";

type Figures = Omit<ProjectConsumption, "project_id" | "project_nombre" | "cliente_departamento" | "project_activo" | "tasks">;

function Cells({ item }: { item: Figures }) {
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

/** Consumidas frente a estimadas, por proyecto y desglosadas por tarea. */
export function ConsumptionTable({ projects }: { projects: ProjectConsumption[] }) {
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
        <div className="table-scroll">
          <table className="table summary-table" aria-label="Horas por proyecto y tarea">
            <thead>
              <tr>
                <th>Proyecto / tarea</th>
                <th className="num">Estimadas</th>
                <th className="num">Consumidas</th>
                <th className="num">En el filtro</th>
                <th className="num">Restante</th>
                <th className="num">% consumo</th>
              </tr>
            </thead>
            <tbody>
              {projects.flatMap((p) => [
                <tr key={`p${p.project_id}`} className="project-row">
                  <th scope="row">
                    {p.project_nombre}
                    {!p.project_activo && <span className="badge inactive-tag">inactivo</span>}
                    <br />
                    <span className="muted">{p.cliente_departamento}</span>
                  </th>
                  <Cells item={p} />
                </tr>,
                ...p.tasks.map((t) => (
                  <tr key={`t${t.task_id}`} className="task-row">
                    <td>
                      {t.task_nombre}
                      {!t.task_activo && <span className="badge inactive-tag">inactiva</span>}
                    </td>
                    <Cells item={t} />
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
