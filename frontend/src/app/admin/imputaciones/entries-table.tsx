import { exportHref, type EntryFilters } from "@/lib/entry-filters";
import { hours2, ESTADO_TEXT } from "@/lib/summary";
import type { AdminEntries } from "@/lib/types";
import { dateText } from "@/lib/week";

export function EntriesTable({
  data,
  filters,
}: {
  data: AdminEntries;
  filters: EntryFilters;
}) {
  return (
    <section aria-label="Imputaciones filtradas">
      <div className="totals-bar">
        <p aria-label="Total filtrado">
          <strong>{data.count}</strong> {data.count === 1 ? "imputación" : "imputaciones"} ·{" "}
          <strong>{hours2(data.total)}</strong>
        </p>
        <div className="downloads">
          <a href={exportHref(filters, "csv")} download>
            Descargar CSV
          </a>
          <a href={exportHref(filters, "xlsx")} download>
            Descargar XLSX
          </a>
        </div>
      </div>
      {data.entries.length === 0 ? (
        <p className="muted">No hay imputaciones con estos filtros.</p>
      ) : (
        <div className="table-scroll card">
          <table className="table" aria-label="Listado de imputaciones">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Proyecto</th>
                <th>Capítulo</th>
                <th>Partida</th>
                <th className="num">Horas</th>
                <th>Nota</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id}>
                  <td>{dateText(e.date)}</td>
                  <td>{e.user_nombre}</td>
                  <td>
                    {e.project_nombre}
                    <br />
                    <span className="muted">{e.cliente_departamento}</span>
                  </td>
                  <td>
                    {e.chapter_codigo} · {e.chapter_descripcion}
                  </td>
                  <td>
                    {e.partida_codigo} · {e.partida_descripcion}
                  </td>
                  <td className="num">{hours2(e.hours)}</td>
                  <td>{e.description}</td>
                  <td>
                    <span className={`badge ${e.status}`}>{ESTADO_TEXT[e.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
