import { expect, test } from "@playwright/test";

import { ADMIN_EMAIL, ADMIN_PASSWORD, login, loginAsAdmin } from "./helpers";

test("una ruta protegida sin sesión lleva al login y vuelve tras entrar", async ({
  page,
}) => {
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusuarios$/);

  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/usuarios$/);
  await expect(page.getByRole("heading", { level: 1, name: "Usuarios" })).toBeVisible();
});

test("con una contraseña incorrecta no se entra", async ({ page }) => {
  await login(page, ADMIN_EMAIL, "contraseña-incorrecta");

  await expect(page.locator("form").getByRole("alert")).toHaveText("Email o contraseña incorrectos");
  await expect(page).toHaveURL(/\/login/);
});

test("el admin entra con una cookie HttpOnly y puede cerrar sesión", async ({
  page,
  context,
}) => {
  await loginAsAdmin(page);
  await expect(page.getByRole("link", { name: "Usuarios" })).toBeVisible();

  const session = (await context.cookies()).find((c) => c.name === "session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  expect(await page.evaluate(() => document.cookie)).not.toContain("session=");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});
