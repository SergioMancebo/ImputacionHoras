import Link from "next/link";

import { PAGE_SIZE, pageCount, pageHref, type EntryFilters, type Screen } from "@/lib/entry-filters";

/** Anterior y siguiente, conservando los filtros. */
export function PagesNav({
  screen,
  filters,
  page,
  count,
}: {
  screen: Screen;
  filters: EntryFilters;
  page: number;
  count: number;
}) {
  const pages = pageCount(count);
  if (pages <= 1) return null;
  return (
    <nav aria-label="Páginas" className="week-links">
      {page > 1 && <Link href={pageHref(screen, filters, page - 1)}>← Anterior</Link>}
      <span>
        Página {page} de {pages} ({PAGE_SIZE} por página)
      </span>
      {page < pages && <Link href={pageHref(screen, filters, page + 1)}>Siguiente →</Link>}
    </nav>
  );
}
