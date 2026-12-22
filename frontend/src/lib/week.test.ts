import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addDays,
  dateText,
  dayLabel,
  dayParts,
  formatDateTime,
  isIsoDate,
  todayIn,
  mondayOf,
  weekDays,
  weekFromParam,
  weekTitle,
} from "./week.ts";

test("el lunes de cualquier día, también cruzando mes y año", () => {
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2026-12-20"), "2026-12-14");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
});

test("la URL elige la semana; si no es una fecha válida, la de hoy", () => {
  assert.equal(weekFromParam("2026-12-17", "2027-02-10"), "2026-12-14");
  assert.equal(weekFromParam("2026-02-30", "2026-12-16"), "2026-12-14");
  assert.equal(weekFromParam("basura", "2026-12-16"), "2026-12-14");
  assert.equal(weekFromParam(undefined, "2026-12-16"), "2026-12-14");
  assert.equal(isIsoDate("2026-12-14"), true);
  assert.equal(isIsoDate("14/12/2026"), false);
});

test("los 7 días de lunes a domingo", () => {
  assert.deepEqual(weekDays("2026-12-14"), [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20",
  ]);
});

test("etiquetas en español", () => {
  assert.equal(dayLabel("2026-12-14"), "lunes 14/12");
  assert.equal(dayLabel("2026-12-20"), "domingo 20/12");
  assert.equal(dateText("2026-12-04"), "04/12/2026");
  assert.deepEqual(dayParts("2026-12-16"), { name: "miércoles", short: "16/12" });
  assert.equal(weekTitle("2026-12-14"), "Semana del 14 de diciembre de 2026");
});

test("hoy depende de la zona horaria de la empresa", () => {
  const instant = new Date("2026-12-14T23:30:00Z");
  assert.equal(todayIn("Europe/Madrid", instant), "2026-12-15");
  assert.equal(todayIn("UTC", instant), "2026-12-14");
});

test("fecha y hora de envío en la zona de la empresa", () => {
  assert.equal(formatDateTime("2026-12-14T16:05:00Z", "Europe/Madrid"), "14/12/2026, 17:05");
});
