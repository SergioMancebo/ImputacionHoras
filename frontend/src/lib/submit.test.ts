import assert from "node:assert/strict";
import { test } from "node:test";

import { canSubmit, formatDateTime, submitSummary } from "./submit.ts";

test("se envía una semana en borrador pasada o en curso, nunca futura ni ya enviada", () => {
  assert.equal(canSubmit("2026-12-14", "2026-12-16", "draft"), true);
  assert.equal(canSubmit("2026-12-16", "2026-12-16", "draft"), true);
  assert.equal(canSubmit("2026-12-07", "2026-12-16", "draft"), true);
  assert.equal(canSubmit("2026-12-21", "2026-12-16", "draft"), false);
  assert.equal(canSubmit("2026-12-14", "2026-12-16", "submitted"), false);
});

test("la confirmación avisa si la semana se queda corta, sin impedir enviar", () => {
  assert.deepEqual(submitSummary("32.00", "8.00"), {
    text: "Has imputado 32,00 de 40,00 h.",
    warning: "⚠ Queda por debajo de tu jornada semanal.",
  });
  assert.deepEqual(submitSummary("40.00", "8.00"), {
    text: "Has imputado 40,00 de 40,00 h.",
    warning: null,
  });
  assert.equal(submitSummary("0.00", "7.50").text, "Has imputado 0,00 de 37,50 h.");
  assert.equal(submitSummary("45.25", "8").warning, null);
});

test("fecha y hora del envío en la zona de la empresa", () => {
  assert.equal(formatDateTime("2026-12-14T16:05:00Z", "Europe/Madrid"), "14/12/2026, 17:05");
  assert.equal(formatDateTime("2026-07-01T22:30:00Z", "Europe/Madrid"), "02/07/2026, 00:30");
});
