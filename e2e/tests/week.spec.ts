import { expect, type Page, test } from "@playwright/test";

import {
  adminToken,
  createEmployee,
  createEntry,
  createProject,
  type Project,
  setTaskActive,
  submitWeekInDb,
  tokenFor,
} from "./api";
import { addDays, login, mondayOf, todayIso, uniqueEmail, uniqueName } from "./helpers";

const PASSWORD = "semana-pass-1";
const LAST_MONDAY = addDays(mondayOf(todayIso()), -7); // semana pasada: ningún día futuro

type Setup = { project: Project; email: string; userId: number; token: string };

/** Empleado y proyecto propios de cada prueba, creados por API. */
async function setup(page: Page, tasks = ["Diseño", "Desarrollo"]): Promise<Setup> {
  const request = page.request;
  const admin = await adminToken(request);
  const email = uniqueEmail("semana");
  const user = await createEmployee(request, admin, email, PASSWORD);
  const project = await createProject(request, admin, uniqueName("Proyecto"), tasks);
  const token = await tokenFor(request, email, PASSWORD);
  return { project, email, userId: user.id, token };
}

async function openWeek(page: Page, email: string, monday = LAST_MONDAY) {
  await login(page, email, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);
  await page.goto(`/?semana=${monday}`);
}

async function impute(page: Page, project: string, task: string, day: string, hours: string) {
  const form = page.getByRole("form", { name: "Nueva imputación" });
  // Mientras se guarda la anterior el botón está desactivado y Enter no envía.
  await expect(form.getByRole("button", { name: "Imputar" })).toBeEnabled();
  await form.getByLabel("Proyecto").selectOption({ label: project });
  await form.getByLabel("Tarea").selectOption({ label: task });
  await form.getByLabel("Día").selectOption(day);
  await form.getByLabel("Horas").fill(hours);
  await form.getByLabel("Horas").press("Enter");
  return form;
}

const dayCard = (page: Page, index: number) =>
  page.getByRole("region", { name: "Resumen de la semana" }).getByRole("listitem").nth(index);
const weekTotal = (page: Page) => page.getByLabel("Total de la semana");

test("imputar en varios días, editar y borrar", async ({ page }) => {
  const { project, email } = await setup(page);
  await openWeek(page, email);

  let form = await impute(page, project.nombre, "Diseño", LAST_MONDAY, "6.5");
  await expect(form.getByRole("status")).toHaveText("Guardado");
  await expect(form.getByLabel("Horas")).toHaveValue("");
  // El proyecto y la tarea se quedan para la siguiente imputación.
  await expect(form.getByLabel("Tarea")).toHaveValue(String(project.tasks[0].id));
  form = await impute(page, project.nombre, "Desarrollo", addDays(LAST_MONDAY, 1), "8");
  await expect(dayCard(page, 1)).toContainText("8,00 / 8,00 h");

  await expect(dayCard(page, 0)).toContainText("6,50 / 8,00 h");
  await expect(dayCard(page, 0)).toContainText("Incompleto");
  await expect(dayCard(page, 1)).toContainText("Completo");
  await expect(weekTotal(page)).toHaveText("Total semana: 14,50 / 40,00 h");

  // Editar: de lunes 6,5 h a miércoles 7 h.
  const lunes = page.getByRole("region", { name: /^Imputaciones del lunes/ });
  await lunes.getByRole("button", { name: "Editar" }).click();
  const edit = page.getByRole("form", { name: "Editar imputación" });
  await edit.getByLabel("Día").selectOption(addDays(LAST_MONDAY, 2));
  await edit.getByLabel("Horas").fill("7");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dayCard(page, 2)).toContainText("7,00 / 8,00 h");
  await expect(dayCard(page, 0)).toContainText("0,00 / 8,00 h");
  await expect(page.getByRole("region", { name: /^Imputaciones del miércoles/ })).toContainText(
    "7 h",
  );

  // Borrar con confirmación en la página.
  const martes = page.getByRole("region", { name: /^Imputaciones del martes/ });
  await martes.getByRole("button", { name: "Borrar" }).click();
  await martes.getByRole("group", { name: "Confirmar borrado" })
    .getByRole("button", { name: "Sí, borrar" })
    .click();
  await expect(martes).toHaveCount(0);
  await expect(dayCard(page, 1)).toContainText("0,00 / 8,00 h");
  await expect(weekTotal(page)).toHaveText("Total semana: 7,00 / 40,00 h");
});

test("aviso no bloqueante al superar la jornada", async ({ page }) => {
  const { project, email } = await setup(page);
  await openWeek(page, email);

  const form = await impute(page, project.nombre, "Diseño", LAST_MONDAY, "9");

  await expect(form.getByRole("status")).toHaveText("Guardado. ⚠ Ese día supera tu jornada.");
  await expect(dayCard(page, 0)).toContainText("9,00 / 8,00 h");
  await expect(dayCard(page, 0)).toContainText("⚠ Supera la jornada");
});

test("los errores del backend se muestran sin perder lo escrito", async ({ page }) => {
  const { project, email } = await setup(page);
  await openWeek(page, email);

  await impute(page, project.nombre, "Diseño", LAST_MONDAY, "20");
  const form = await impute(page, project.nombre, "Diseño", LAST_MONDAY, "5");

  await expect(form.getByRole("alert")).toHaveText("Con estas horas el día pasaría de 24 h");
  await expect(form.getByLabel("Horas")).toHaveValue("5");
});

test("una tarea inactiva no se ofrece, pero su registro previo se edita", async ({ page }) => {
  const { project, email, token } = await setup(page);
  const [diseno, desarrollo] = project.tasks;
  await createEntry(page.request, token, {
    date: LAST_MONDAY,
    project_id: project.id,
    task_id: diseno.id,
    hours: "2",
  });
  await setTaskActive(page.request, await adminToken(page.request), diseno.id, false);
  await openWeek(page, email);

  const form = page.getByRole("form", { name: "Nueva imputación" });
  await form.getByLabel("Proyecto").selectOption({ label: project.nombre });
  const options = form.getByLabel("Tarea").getByRole("option");
  await expect(options).toHaveText(["Desarrollo"]);
  await expect(form.getByLabel("Tarea")).toHaveValue(String(desarrollo.id));

  const lunes = page.getByRole("region", { name: /^Imputaciones del lunes/ });
  await expect(lunes.getByText("inactivo")).toBeVisible();
  await lunes.getByRole("button", { name: "Editar" }).click();
  const edit = page.getByRole("form", { name: "Editar imputación" });
  await expect(edit.getByLabel("Tarea")).toHaveValue(String(diseno.id));
  await edit.getByLabel("Horas").fill("3");
  await edit.getByLabel("Descripción (opcional)").fill("Corregido");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(lunes).toContainText("3 h");
  await expect(lunes).toContainText("Corregido");
  await expect(dayCard(page, 0)).toContainText("3,00 / 8,00 h");
});

test("navegación entre semanas y días futuros bloqueados", async ({ page }) => {
  const { email } = await setup(page);
  const thisMonday = mondayOf(todayIso());
  await login(page, email, PASSWORD);

  await page.getByRole("link", { name: "← Semana anterior" }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${addDays(thisMonday, -7)}$`));
  await page.getByRole("link", { name: "Semana actual" }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${thisMonday}$`));

  // En la semana actual, los días posteriores a hoy no se pueden elegir.
  const days = page.getByRole("form", { name: "Nueva imputación" }).getByLabel("Día");
  for (let i = 0; i < 7; i++) {
    const day = addDays(thisMonday, i);
    const option = days.locator(`option[value="${day}"]`);
    if (day > todayIso()) await expect(option).toBeDisabled();
    else await expect(option).toBeEnabled();
  }

  await page.getByRole("link", { name: "Semana siguiente →" }).click();
  await expect(page.getByRole("note")).toHaveText(
    "Semana futura: todavía no se pueden imputar horas.",
  );
  await expect(page.getByRole("form", { name: "Nueva imputación" })).toHaveCount(0);

  await page.getByLabel("Ir a la fecha").fill("2026-03-04");
  await page.getByRole("button", { name: "Ir" }).click();
  await expect(page).toHaveURL(/semana=2026-03-04$/);
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(
    "Semana del 2 de marzo de 2026",
  );
});

test("una semana enviada se ve en solo lectura", async ({ page }) => {
  const { project, email, userId, token } = await setup(page);
  await createEntry(page.request, token, {
    date: LAST_MONDAY,
    project_id: project.id,
    task_id: project.tasks[0].id,
    hours: "4",
  });
  submitWeekInDb(userId, LAST_MONDAY);
  await openWeek(page, email);

  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada");
  await expect(page.getByRole("note")).toHaveText(
    "Esta semana está enviada: no se puede imputar, editar ni borrar.",
  );
  await expect(page.getByRole("form", { name: "Nueva imputación" })).toHaveCount(0);
  const lunes = page.getByRole("region", { name: /^Imputaciones del lunes/ });
  await expect(lunes).toContainText("4 h");
  await expect(lunes.getByRole("button")).toHaveCount(0);
});
