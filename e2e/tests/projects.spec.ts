import { expect, type Page, test } from "@playwright/test";

import { expectHome, login, loginAsAdmin, uniqueEmail, uniqueName } from "./helpers";

async function createProject(page: Page, nombre: string) {
  const form = page.getByRole("form", { name: "Nuevo proyecto" });
  await form.getByLabel("Nombre").fill(nombre);
  await form.getByLabel("Cliente o departamento").fill("Cliente E2E");
  await form.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(form.getByRole("status")).toHaveText(`Proyecto «${nombre}» creado`);
  await page.getByRole("navigation", { name: "Proyectos" }).getByRole("link", { name: nombre }).click();
  return page.getByRole("region", { name: nombre });
}

test("el admin crea un proyecto con un capítulo y dos partidas, ve la suma y desactiva una", async ({
  page,
}) => {
  const nombre = uniqueName("Web E2E");
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Proyectos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Proyectos, capítulos y partidas",
  );

  const card = await createProject(page, nombre);
  await expect(card.getByLabel("Total estimado")).toHaveText("Estimado: 0 h");
  const addChapter = card.getByRole("form", { name: "Nuevo capítulo" });
  await addChapter.getByLabel("Código del nuevo capítulo").fill("2");
  await addChapter.getByLabel("Descripción").fill("ALBAÑILERÍA");
  await addChapter.getByRole("button", { name: "Añadir capítulo" }).click();
  await card.getByRole("button", { name: "2 · ALBAÑILERÍA" }).click();
  const chapter = card.getByRole("region", { name: "2 · ALBAÑILERÍA" });

  for (const [codigo, descripcion, horas] of [
    ["201", "Diseño", "40"],
    ["202", "Desarrollo", "12,5"],
    ["203", "Sin estimar", ""],
  ]) {
    const add = chapter.getByRole("form", { name: "Nueva partida" });
    await add.getByLabel("Código de la nueva partida").fill(codigo);
    await add.getByLabel("Descripción").fill(descripcion);
    await add.getByLabel("Horas estimadas (opcional)").fill(horas);
    await add.getByRole("button", { name: "Añadir partida" }).click();
    await expect(chapter.getByRole("row", { name: `${codigo} ${descripcion}` })).toBeVisible();
  }
  await expect(card.getByLabel("Total estimado")).toHaveText("Estimado: 52,5 h");
  await expect(chapter).toContainText("3 partidas · estimado 52,5 h");

  const diseno = chapter.getByRole("row", { name: "201 Diseño" });
  await diseno.getByLabel("Estado de la partida").selectOption("false");
  await diseno.getByRole("button", { name: "Guardar" }).click();
  await expect(diseno.getByRole("status")).toHaveText("Partida guardada");
  // La inactiva sigue sumando en el total, pero no en el de activas.
  await expect(card.getByLabel("Total estimado")).toHaveText("Estimado: 52,5 h (activas: 12,5 h)");

  // Un código repetido en el proyecto da error y no cambia nada.
  const otra = chapter.getByRole("row", { name: "202 Desarrollo" });
  await otra.getByLabel("Código de la partida").fill("201");
  await otra.getByRole("button", { name: "Guardar" }).click();
  await expect(otra.getByRole("alert")).toBeVisible();

  await page.reload();
  await card.getByRole("button", { name: "2 · ALBAÑILERÍA" }).click();
  await expect(diseno.getByLabel("Estado de la partida")).toHaveValue("false");
  await expect(otra.getByLabel("Código de la partida")).toHaveValue("202");
  await expect(otra.getByLabel("Horas estimadas")).toHaveValue("12,5");
});

test("el admin edita y desactiva un proyecto; un nombre repetido da error", async ({
  page,
}) => {
  const nombre = uniqueName("Interno E2E");
  await loginAsAdmin(page);
  await page.goto("/admin/proyectos");
  const card = await createProject(page, nombre);

  const datos = card.getByRole("form", { name: "Datos del proyecto" });
  await datos.getByLabel("Estado").selectOption("false");
  await datos.getByRole("button", { name: "Guardar proyecto" }).click();
  await expect(datos.getByRole("status")).toHaveText("Proyecto guardado");
  await expect(card.locator(".project-head .badge")).toHaveText("Inactivo");

  const form = page.getByRole("form", { name: "Nuevo proyecto" });
  await form.getByLabel("Nombre").fill(nombre.toUpperCase());
  await form.getByLabel("Cliente o departamento").fill("Otro");
  await form.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(form.getByRole("alert")).toHaveText("Ya existe un proyecto con ese nombre");
});

test("un empleado no ve ni abre la gestión de proyectos", async ({ page }) => {
  const email = uniqueEmail("sin-proyectos");
  await loginAsAdmin(page);
  await page.goto("/admin/usuarios");
  const form = page.getByRole("form", { name: "Nuevo usuario" });
  await form.getByLabel("Nombre").fill("Sin Proyectos");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Contraseña inicial").fill("sin-proyectos-1");
  await form.getByRole("button", { name: "Crear usuario" }).click();
  await expect(form.getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await login(page, email, "sin-proyectos-1");
  await expectHome(page);
  await expect(page.getByRole("link", { name: "Proyectos" })).toHaveCount(0);
  await page.goto("/admin/proyectos");
  await expect(page).toHaveURL(/\/$/);
});
