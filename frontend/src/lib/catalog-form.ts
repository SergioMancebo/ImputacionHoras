/**
 * Formularios del catálogo → cuerpo que espera la API.
 * Los campos vacíos o no enviados no se mandan, así que no se cambian.
 */
type Payload = Record<string, string | boolean>;

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

function common(form: FormData, fields: string[]): Payload {
  const payload: Payload = {};
  for (const field of fields) {
    if (text(form, field)) payload[field] = text(form, field);
  }
  if (text(form, "activo")) payload.activo = text(form, "activo") === "true";
  return payload;
}

export function projectPayload(form: FormData): Payload {
  return common(form, ["nombre", "cliente_departamento"]);
}

export function taskPayload(form: FormData): Payload {
  const payload = common(form, ["nombre"]);
  const hours = text(form, "horas_estimadas").replace(",", ".");
  if (hours) payload.horas_estimadas = hours;
  return payload;
}
