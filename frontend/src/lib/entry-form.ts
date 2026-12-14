/** Formulario de imputación → cuerpo de POST/PUT /time-entries (edición completa). */
export function entryPayload(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  return {
    date: text("date"),
    project_id: Number(text("project_id")),
    task_id: Number(text("task_id")),
    hours: text("hours").replace(",", "."),
    description: text("description"),
  };
}
