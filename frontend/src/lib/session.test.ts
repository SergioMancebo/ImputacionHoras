import assert from "node:assert/strict";
import { test } from "node:test";

import { safeNextPath, sessionCookieOptions } from "./session.ts";

test("la cookie de sesión es HttpOnly, SameSite=Lax y dura lo que el token", () => {
  const options = sessionCookieOptions(3600);
  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal(options.maxAge, 3600);
});

test("tras el login solo se redirige a rutas internas", () => {
  assert.equal(safeNextPath("/admin/usuarios"), "/admin/usuarios");
  assert.equal(safeNextPath("https://malo.example.com"), "/");
  assert.equal(safeNextPath("//malo.example.com"), "/");
  assert.equal(safeNextPath(undefined), "/");
  assert.equal(safeNextPath(["/a"]), "/");
});
