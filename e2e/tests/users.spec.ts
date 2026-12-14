import { expect, test } from "@playwright/test";

import { login, loginAsAdmin, uniqueEmail } from "./helpers";

test("el admin da de alta un empleado, que entra sin acceso a lo de admin", async ({
  page,
}) => {
  const email = uniqueEmail("empleado");
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Usuarios" }).click();

  const form = page.getByRole("form", { name: "Nuevo usuario" });
  await form.getByLabel("Nombre").fill("Empleado E2E");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Contraseña inicial").fill("empleado-pass-1");
  await form.getByLabel("Jornada (h/día)").fill("7.5");
  await form.getByRole("button", { name: "Crear usuario" }).click();

  await expect(form.getByRole("status")).toHaveText(`Usuario ${email} creado`);
  const row = page.getByRole("row", { name: email });
  await expect(row).toContainText("Empleado E2E");
  await expect(row.getByLabel("Rol")).toHaveValue("employee");
  await expect(row.getByLabel("Jornada")).toHaveValue("7.5");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await login(page, email, "empleado-pass-1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hola, Empleado E2E");
  await expect(page.getByText("7,5 h")).toBeVisible();
  await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);

  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/$/);
});

test("un empleado desactivado por el admin ya no puede entrar", async ({ page }) => {
  const email = uniqueEmail("baja");
  await loginAsAdmin(page);
  await page.goto("/admin/usuarios");
  const form = page.getByRole("form", { name: "Nuevo usuario" });
  await form.getByLabel("Nombre").fill("Baja E2E");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Contraseña inicial").fill("baja-pass-1");
  await form.getByRole("button", { name: "Crear usuario" }).click();
  await expect(form.getByRole("status")).toBeVisible();

  const row = page.getByRole("row", { name: email });
  await row.getByLabel("Estado").selectOption("false");
  await row.getByRole("button", { name: "Guardar" }).click();
  await expect(row.getByRole("status")).toHaveText("Cambios guardados");
  await expect(row.getByLabel("Estado")).toHaveValue("false");
  await page.reload();
  await expect(page.getByRole("row", { name: email }).getByLabel("Estado")).toHaveValue("false");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await login(page, email, "baja-pass-1");
  await expect(page.locator("form").getByRole("alert")).toHaveText("Usuario desactivado");
});

test("el admin no puede quitarse el rol ni desactivarse", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/usuarios");
  const row = page.getByRole("row", { name: process.env.ADMIN_EMAIL });

  await expect(row.getByLabel("Rol")).toBeDisabled();
  await expect(row.getByLabel("Estado")).toBeDisabled();
});
