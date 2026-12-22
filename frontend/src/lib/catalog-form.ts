/**
 * Formularios del catálogo → cuerpo que espera la API.
 * Los campos vacíos o no enviados no se mandan, así que no se cambian.
 */
type Payload = Record<string, string | boolean | null>;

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

export function chapterPayload(form: FormData): Payload {
  return common(form, ["codigo", "descripcion"]);
}

/** Las horas estimadas vacías se envían como null: quitan la estimación. */
export function partidaPayload(form: FormData): Payload {
  const payload = common(form, ["codigo", "descripcion"]);
  if (form.has("horas_estimadas")) {
    payload.horas_estimadas = text(form, "horas_estimadas").replace(",", ".") || null;
  }
  return payload;
}
