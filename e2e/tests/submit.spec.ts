import { expect, type Page, test } from "@playwright/test";

import {
  adminToken,
  createEmployee,
  createEntry,
  createProject,
  submitWeek,
  tokenFor,
} from "./api";
import {
  addDays,
  login,
  loginAsAdmin,
  mondayOf,
  todayIso,
  uniqueEmail,
  uniqueName,
} from "./helpers";

const PASSWORD = "envio-pass-1";
const LAST_MONDAY = addDays(mondayOf(todayIso()), -7);

async function employeeWithProject(page: Page) {
  const admin = await adminToken(page.request);
  const email = uniqueEmail("envio");
  const user = await createEmployee(page.request, admin, email, PASSWORD);
  const project = await createProject(page.request, admin, uniqueName("Envío"), [
    "Diseño",
    "Desarrollo",
  ]);
  return { email, user, project };
}

async function impute(page: Page, project: string, day: string, hours: string) {
  const form = page.getByRole("form", { name: "Nueva imputación" });
  await expect(form.getByRole("button", { name: "Imputar" })).toBeEnabled();
  await form.getByLabel("Proyecto").selectOption({ label: project });
  await form.getByLabel("Tarea").selectOption({ label: "Diseño" });
  await form.getByLabel("Día").selectOption(day);
  await form.getByLabel("Horas").fill(hours);
  await form.getByLabel("Horas").press("Enter");
  await expect(form.getByRole("button", { name: "Imputar" })).toBeEnabled();
  await expect(form.getByRole("status")).toContainText("Guardado");
}

test("imputar → enviar → solo lectura → el admin devuelve → volver a editar → resumen", async ({
  page,
  browser,
}) => {
  const { email, project } = await employeeWithProject(page);
  const tuesday = addDays(LAST_MONDAY, 1);

  // 1. Imputar en dos días de la semana pasada.
  await login(page, email, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);
  await page.goto(`/?semana=${LAST_MONDAY}`);
  await impute(page, project.nombre, LAST_MONDAY, "8");
  await impute(page, project.nombre, tuesday, "4");

  // 2. Enviar con confirmación en la página, que avisa de que faltan horas.
  await page.getByRole("button", { name: "Enviar semana" }).click();
  const confirm = page.getByRole("group", { name: "Confirmar envío" });
  await expect(confirm).toContainText("Has imputado 12,00 de 40,00 h.");
  await expect(confirm).toContainText("⚠ Queda por debajo de tu jornada semanal.");
  await confirm.getByRole("button", { name: "Sí, enviar" }).click();

  // 3. Solo lectura.
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada");
  await expect(page.getByRole("note")).toHaveText(
    "Esta semana está enviada: no se puede imputar, editar ni borrar.",
  );
  await expect(page.getByText(/^Enviada el \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}\./)).toBeVisible();
  await expect(page.getByRole("form", { name: "Nueva imputación" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Borrar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enviar semana" })).toHaveCount(0);

  // 4. El admin la encuentra filtrando por usuario y la devuelve a borrador.
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await loginAsAdmin(adminPage);
  await adminPage.getByRole("link", { name: "Semanas" }).click();
  await expect(adminPage.getByRole("heading", { level: 1 })).toHaveText("Semanas del equipo");
  const filters = adminPage.getByRole("form", { name: "Filtrar semanas" });
  await filters.getByLabel("Estado").selectOption({ label: "Enviadas" });
  await filters.getByLabel("Usuario").selectOption({ label: `Empleado Semana (${email})` });
  await filters.getByLabel("Desde (semana)").fill(tuesday);
  await filters.getByLabel("Hasta (semana)").fill(tuesday);
  await filters.getByRole("button", { name: "Filtrar" }).click();
  await expect(adminPage).toHaveURL(new RegExp(`estado=submitted.*desde=${tuesday}`));
  const row = adminPage.getByRole("row", { name: `Empleado Semana, semana del ${LAST_MONDAY}` });
  await expect(row).toContainText(email);
  await expect(row).toContainText("12,00 / 40,00 h");
  await row.getByRole("button", { name: "Devolver a borrador" }).click();
  await row
    .getByRole("group", { name: "Confirmar devolución" })
    .getByRole("button", { name: "Sí, devolver" })
    .click();
  await expect(adminPage.getByText("No hay semanas con estos filtros.")).toBeVisible();
  await adminContext.close();

  // 5. El empleado vuelve a poder editar.
  await page.reload();
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Borrador");
  const lunes = page.getByRole("region", { name: /^Imputaciones del lunes/ });
  await lunes.getByRole("button", { name: "Editar" }).click();
  const edit = page.getByRole("form", { name: "Editar imputación" });
  await edit.getByLabel("Horas").fill("7");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(lunes).toContainText("7 h");

  // 6. Resumen semanal y mensual.
  await page.getByRole("link", { name: "Resumen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Resumen de horas");
  await page.goto(`/resumen?semana=${LAST_MONDAY}&mes=${LAST_MONDAY.slice(0, 7)}`);
  const weekly = page.getByRole("region", { name: "Resumen semanal" });
  await expect(weekly.getByLabel("Estado de la semana")).toHaveText("Borrador");
  await expect(weekly.getByLabel("Total semanal")).toContainText("11,00 / 40,00 h");
  const weekTable = weekly.getByRole("table", { name: "Horas de la semana por proyecto y tarea" });
  await expect(weekTable.getByRole("row", { name: project.nombre })).toContainText("11,00 h");
  await expect(weekTable.getByRole("row", { name: /Diseño/ })).toContainText("11,00 h");

  const sameMonth = tuesday.slice(0, 7) === LAST_MONDAY.slice(0, 7);
  const monthly = page.getByRole("region", { name: "Resumen mensual" });
  await expect(monthly.getByLabel("Total mensual")).toContainText(sameMonth ? "11,00 h" : "7,00 h");
});

test("el resumen mensual reparte una semana que cruza de mes", async ({ page }) => {
  const { email, project } = await employeeWithProject(page);
  const token = await tokenFor(page.request, email, PASSWORD);
  const [diseno, desarrollo] = project.tasks;
  const entry = (date: string, task_id: number, hours: string) =>
    createEntry(page.request, token, { date, project_id: project.id, task_id, hours });
  // Semana del lunes 30/11/2026 al domingo 06/12/2026.
  await entry("2026-11-30", diseno.id, "3");
  await entry("2026-12-01", desarrollo.id, "2.5");
  await entry("2026-12-06", diseno.id, "1.25");
  await submitWeek(page.request, token, "2026-11-30");

  await login(page, email, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);
  await page.goto("/resumen?semana=2026-11-30&mes=2026-11");

  const weekly = page.getByRole("region", { name: "Resumen semanal" });
  await expect(weekly.getByLabel("Estado de la semana")).toHaveText("Enviada");
  await expect(weekly.getByLabel("Total semanal")).toContainText("6,75 / 40,00 h");

  const monthly = page.getByRole("region", { name: "Resumen mensual" });
  await expect(monthly.getByRole("heading", { level: 2 })).toHaveText("Noviembre de 2026");
  await expect(monthly.getByLabel("Total mensual")).toContainText("3,00 h");
  await expect(monthly).toContainText("En semanas enviadas: 3,00 h · En borrador: 0,00 h");

  await monthly.getByRole("link", { name: "Mes siguiente →" }).click();
  await expect(page).toHaveURL(/mes=2026-12/);
  await expect(monthly.getByRole("heading", { level: 2 })).toHaveText("Diciembre de 2026");
  await expect(monthly.getByLabel("Total mensual")).toContainText("3,75 h");
  const table = monthly.getByRole("table", { name: "Horas del mes por proyecto y tarea" });
  await expect(table.getByRole("row", { name: /Desarrollo/ })).toContainText("2,50 h");
  await expect(table.getByRole("row", { name: /Diseño/ })).toContainText("1,25 h");
  // La semana del resumen semanal se conserva al cambiar de mes.
  await expect(weekly.getByLabel("Total semanal")).toContainText("6,75 / 40,00 h");
});

test("una semana futura no se puede enviar y un empleado no abre la pantalla de semanas", async ({
  page,
}) => {
  const { email } = await employeeWithProject(page);
  await login(page, email, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);

  // La semana en curso se puede enviar; la siguiente, no.
  await expect(page.getByRole("button", { name: "Enviar semana" })).toBeVisible();
  await page.getByRole("link", { name: "Semana siguiente →" }).click();
  await expect(page.getByRole("note")).toContainText("Semana futura");
  await expect(page.getByRole("button", { name: "Enviar semana" })).toHaveCount(0);

  await expect(page.getByRole("link", { name: "Semanas" })).toHaveCount(0);
  await page.goto("/admin/semanas");
  await expect(page).toHaveURL(/\/$/);
});
