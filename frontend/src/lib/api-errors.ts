const FIELD_LABELS: Record<string, string> = {
  nombre: "Nombre",
  email: "Email",
  password: "Contraseña",
  rol: "Rol",
  jornada_diaria: "Jornada",
  activo: "Estado",
  date: "Día",
  hours: "Horas",
  project_id: "Proyecto",
  partida_id: "Partida",
  description: "Nota",
  codigo: "Código",
  descripcion: "Descripción",
  horas_estimadas: "Horas estimadas",
};

type ValidationItem = { loc?: (string | number)[]; msg?: string };

/** Convierte el `detail` de un error de FastAPI en un mensaje para el usuario. */
export function errorMessage(detail: unknown, fallback = "Algo ha fallado"): string {
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const fields = detail
      .map((item: ValidationItem) => String(item.loc?.at(-1) ?? ""))
      .map((field) => FIELD_LABELS[field] ?? field)
      .filter(Boolean);
    const unique = [...new Set(fields)];
    if (unique.length > 0) return `Revisa estos campos: ${unique.join(", ")}`;
  }
  return fallback;
}
