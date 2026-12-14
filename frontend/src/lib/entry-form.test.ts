import assert from "node:assert/strict";
import { test } from "node:test";

import { entryPayload } from "./entry-form.ts";

test("imputación: números, coma decimal y descripción recortada", () => {
  const form = new FormData();
  form.set("date", "2026-12-14");
  form.set("project_id", "3");
  form.set("task_id", "7");
  form.set("hours", "2,5");
  form.set("description", "  Maqueta ");
  assert.deepEqual(entryPayload(form), {
    date: "2026-12-14",
    project_id: 3,
    task_id: 7,
    hours: "2.5",
    description: "Maqueta",
  });
});
