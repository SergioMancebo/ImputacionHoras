import type { CatalogProject, TimeEntry } from "@/lib/types";
import { dayLabel, weekDays } from "@/lib/week";

import { EntryItem } from "./entry-item";

/** Imputaciones de la semana agrupadas por día (solo los días con horas). */
export function EntryList({
  entries,
  catalog,
  monday,
  today,
  readOnly,
}: {
  entries: TimeEntry[];
  catalog: CatalogProject[];
  monday: string;
  today: string;
  readOnly: boolean;
}) {
  if (entries.length === 0) {
    return <p className="muted">No hay imputaciones esta semana.</p>;
  }
  return (
    <div className="stack">
      {weekDays(monday)
        .map((day) => ({ day, items: entries.filter((e) => e.date === day) }))
        .filter(({ items }) => items.length > 0)
        .map(({ day, items }) => (
          <section key={day} aria-label={`Imputaciones del ${dayLabel(day)}`}>
            <h3 className="day-heading">{dayLabel(day)}</h3>
            <ul className="entries">
              {items.map((entry) => (
                <EntryItem
                  key={entry.id}
                  entry={entry}
                  catalog={catalog}
                  monday={monday}
                  today={today}
                  readOnly={readOnly}
                />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
