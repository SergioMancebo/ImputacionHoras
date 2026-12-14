import { dayLabel, weekDays } from "@/lib/week";

/** Días de la semana; los futuros aparecen deshabilitados. */
export function DaySelect({
  monday,
  today,
  defaultValue,
}: {
  monday: string;
  today: string;
  defaultValue: string;
}) {
  return (
    <label>
      Día
      <select name="date" defaultValue={defaultValue} required>
        {weekDays(monday).map((day) => (
          <option key={day} value={day} disabled={day > today}>
            {dayLabel(day)}
            {day > today ? " (futuro)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
