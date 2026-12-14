/**
 * Convierte el formulario de usuario en el cuerpo que espera la API.
 * Los campos vacíos o deshabilitados no se envían, así que no se cambian.
 */
export function userPayload(form: FormData, { isNew }: { isNew: boolean }) {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const payload: Record<string, string | boolean> = {};

  if (isNew) {
    payload.nombre = text("nombre");
    payload.email = text("email");
  }
  if (text("rol")) payload.rol = text("rol");
  if (text("jornada_diaria")) {
    payload.jornada_diaria = text("jornada_diaria").replace(",", ".");
  }
  if (text("activo")) payload.activo = text("activo") === "true";
  const password = String(form.get("password") ?? "");
  if (isNew || password) payload.password = password;
  return payload;
}
