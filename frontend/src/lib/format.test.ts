import assert from "node:assert/strict";
import { test } from "node:test";

import { formatHours } from "./format.ts";

test("las horas se muestran en formato español y sin ceros sobrantes", () => {
  assert.equal(formatHours("160.50"), "160,5 h");
  assert.equal(formatHours("8.00"), "8 h");
  assert.equal(formatHours("0.25"), "0,25 h");
  assert.equal(formatHours(1234.5), "1234,5 h");
  assert.equal(formatHours(12345), "12.345 h");
});
