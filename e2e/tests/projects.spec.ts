import { expect, type Page, test } from "@playwright/test";

import { login, loginAsAdmin, uniqueEmail } from "./helpers";

function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

async function createProject(page: Page, nombre: string) {
  const form = page.getByRole("form", { name: "Nuevo proyecto" });
  await form.getByLabel("Nombre").fill(nombre);
  await form.getByLabel("Cliente o departamento").fill("Cliente E2E");
  await form.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(form.getByRole("status")).toHaveText(`Proyecto «${nombre}» creado`);
  return page.getByRole("region", { name: nombre });
}

test("el admin crea un proyecto con dos tareas, ve la suma y desactiva una", async ({
  page,
}) => {
  const nombre = uniqueName("Web E2E");
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Proyectos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Proyectos y tareas");

  const card = await createProject(page, nombre);
  await expect(card.getByLabel("Total estimado")).toHaveText("Estimado: 0 h");

  for (const [tarea, horas] of [
    ["Diseño", "40"],
    ["Desarrollo", "12,5"],
  ]) {
    const add = card.getByRole("form", { name: "Nueva tarea" });
    await add.getByLabel("Nueva tarea").fill(tarea);
    await add.getByLabel("Horas estimadas").fill(horas.replace(",", "."));
    await add.getByRole("button", { name: "Añadir tarea" }).click();
    await expect(card.getByRole("row", { name: tarea })).toBeVisible();
  }
  await expect(card.getByLabel("Total estimado")).toHaveText("Estimado: 52,5 h");

  const diseno = card.getByRole("row", { name: "Diseño" });
  await diseno.getByLabel("Estado de la tarea").selectOption("false");
  await diseno.getByRole("button", { name: "Guardar" }).click();
  await expect(diseno.getByRole("status")).toHaveText("Tarea guardada");

  // La tarea inactiva sigue sumando en el total, pero no en el de activas.
  await expect(card.getByLabel("Total estimado")).toHaveText(
    "Estimado: 52,5 h (activas: 12,5 h)",
  );
  await expect(diseno.getByLabel("Estado de la tarea")).toHaveValue("false");
  await expect(
    card.getByRole("row", { name: "Desarrollo" }).getByLabel("Estado de la tarea"),
  ).toHaveValue("true");

  await page.reload();
  const recargada = page.getByRole("region", { name: nombre });
  await expect(
    recargada.getByRole("row", { name: "Diseño" }).getByLabel("Estado de la tarea"),
  ).toHaveValue("false");
  await expect(recargada.getByLabel("Total estimado")).toHaveText(
    "Estimado: 52,5 h (activas: 12,5 h)",
  );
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
  await expect(card.locator(".badge")).toHaveText("Inactivo");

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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hola, Sin Proyectos");
  await expect(page.getByRole("link", { name: "Proyectos" })).toHaveCount(0);
  await page.goto("/admin/proyectos");
  await expect(page).toHaveURL(/\/$/);
});
