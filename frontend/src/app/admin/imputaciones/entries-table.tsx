import Link from "next/link";

import { PAGE_SIZE, exportHref, pageCount, pageHref, type EntryFilters } from "@/lib/entry-filters";
import { hours2, ESTADO_TEXT } from "@/lib/summary";
import type { AdminEntries } from "@/lib/types";

const DATE = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

export function EntriesTable({
  data,
  filters,
  page,
}: {
  data: AdminEntries;
  filters: EntryFilters;
  page: number;
}) {
  const pages = pageCount(data.count);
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
        <div className="table-scroll">
          <table className="table" aria-label="Listado de imputaciones">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Proyecto</th>
                <th>Tarea</th>
                <th className="num">Horas</th>
                <th>Descripción</th>
                <th>Semana</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id}>
                  <td>{DATE.format(new Date(`${e.date}T00:00:00Z`))}</td>
                  <td>{e.user_nombre}</td>
                  <td>
                    {e.project_nombre}
                    <br />
                    <span className="muted">{e.cliente_departamento}</span>
                  </td>
                  <td>{e.task_nombre}</td>
                  <td className="num">{hours2(e.hours)}</td>
                  <td>{e.description}</td>
                  <td>
                    <span className={`badge ${e.estado}`}>{ESTADO_TEXT[e.estado]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="week-links">
          {page > 1 && <Link href={pageHref(filters, page - 1)}>← Anterior</Link>}
          <span>
            Página {page} de {pages} ({PAGE_SIZE} por página)
          </span>
          {page < pages && <Link href={pageHref(filters, page + 1)}>Siguiente →</Link>}
        </nav>
      )}
    </section>
  );
}
