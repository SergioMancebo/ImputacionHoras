import { expect, type Page, test } from "@playwright/test";

import {
  adminToken,
  createEmployee,
  createEntry,
  createProject,
  savedEntries,
  submitEntries,
  tokenFor,
} from "./api";
import {
  addDays,
  cell,
  expectHome,
  login,
  loginAsAdmin,
  mondayOf,
  saveStatus,
  todayIso,
  uniqueEmail,
  uniqueName,
} from "./helpers";

const PASSWORD = "envio-pass-1";
const MONDAY = addDays(mondayOf(todayIso()), -7);
const day = (n: number) => addDays(MONDAY, n);
const DISENO = "101 Diseño";

async function employeeWithProject(page: Page) {
  const admin = await adminToken(page.request);
  const email = uniqueEmail("envio");
  const nombre = uniqueName("Envía");
  await createEmployee(page.request, admin, email, PASSWORD, nombre);
  const project = await createProject(page.request, admin, uniqueName("Envío"), [
    "Diseño",
    "Desarrollo",
  ]);
  const token = await tokenFor(page.request, email, PASSWORD);
  const [diseno, desarrollo] = project.partidas;
  return { email, nombre, project, token, diseno, desarrollo };
}

const statuses = async (page: Page, token: string) =>
  (await savedEntries(page.request, token, MONDAY)).map((e) => e[4]);

test("se envían solo las seleccionadas y el admin devuelve solo una", async ({
  page,
  browser,
}) => {
  const { email, nombre, token, diseno, desarrollo } = await employeeWithProject(page);
  for (const [date, partida, hours] of [
    [day(0), diseno, "8"],
    [day(1), diseno, "4"],
    [day(2), desarrollo, "2"],
  ] as const) {
    await createEntry(page.request, token, { date, partida_id: partida.id, hours });
  }
  await login(page, email, PASSWORD);
  await expectHome(page);
  await page.goto(`/?semana=${MONDAY}`);

  // 1. Nada marcado de salida; se marca la fila de Diseño y no la otra.
  const button = page.getByRole("button", { name: /^Enviar seleccionadas/ });
  await expect(button).toHaveText("Enviar seleccionadas (0)");
  await expect(button).toBeDisabled();
  await page.getByRole("checkbox", { name: `Seleccionar la fila ${DISENO}` }).check();
  await expect(button).toHaveText("Enviar seleccionadas (2)");
  await expect(
    page.getByRole("checkbox", { name: "Seleccionar todos los borradores de la semana" }),
  ).toHaveJSProperty("indeterminate", true);

  // 2. Un cambio sin salir de la celda se guarda antes de enviar.
  await cell(page, DISENO, day(1)).fill("4,5");
  await button.click();
  const confirm = page.getByRole("group", { name: "Confirmar envío" });
  await expect(confirm).toContainText("2 imputaciones (12,50 h)");
  await confirm.getByRole("button", { name: "Sí, enviar" }).click();
  await expect(page.getByRole("status", { name: "Resultado del envío" })).toHaveText(
    "Enviado: 2 imputaciones (12,50 h)",
  );

  // 3. Lo enviado, con candado; lo no seleccionado sigue en borrador y editable.
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada en parte");
  await expect(cell(page, DISENO, day(0))).toHaveAttribute("readonly", "");
  await cell(page, "102 Desarrollo", day(2)).fill("3");
  await cell(page, "102 Desarrollo", day(2)).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "101", "8.00", "", "submitted"],
    [day(1), "101", "4.50", "", "submitted"],
    [day(2), "102", "3.00", "", "draft"],
  ]);

  // 4. El admin devuelve a borrador solo la del lunes.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await loginAsAdmin(admin);
  await admin.getByRole("link", { name: "Envíos" }).click();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText("Envíos");
  const filters = admin.getByRole("form", { name: "Filtrar imputaciones" });
  await expect(filters.getByLabel("Estado")).toHaveValue("draft");
  await filters.getByLabel("Desde").fill(MONDAY);
  await filters.getByLabel("Hasta").fill(day(6));
  await filters.getByLabel("Usuario").selectOption({ label: `${nombre} (${email})` });
  await filters.getByLabel("Estado").selectOption({ label: "Enviadas" });
  await filters.getByRole("button", { name: "Filtrar" }).click();
  await expect(admin.getByLabel("Total filtrado")).toHaveText("2 imputaciones · 12,50 h");
  const list = admin.getByRole("table", { name: "Imputaciones para enviar o devolver" });
  await list.getByRole("checkbox", { name: /, 101$/ }).nth(0).check();
  const reopened = await list.getByRole("row").nth(1).getAttribute("aria-label");
  await admin.getByRole("button", { name: "Devolver a borrador (1)" }).click();
  await admin.getByRole("button", { name: "Sí, devolver" }).click();
  await expect(admin.getByText(/^1 imputación \(.*\) → devueltas a borrador$/)).toBeVisible();
  await expect(admin.getByLabel("Total filtrado")).toContainText("1 imputación ·");
  expect((await statuses(page, token)).filter((s) => s === "submitted")).toHaveLength(1);

  // Las horas por usuario separan borrador y enviadas.
  await expect(
    admin.getByRole("table", { name: "Horas por usuario" }).getByRole("row", { name: email }),
  ).toContainText("15,50 h");
  await adminContext.close();

  // 5. El empleado puede volver a editar la devuelta, y solo esa.
  const isMonday = reopened?.includes(MONDAY.split("-").reverse().join("/"));
  await page.reload();
  const [open, closed] = isMonday ? [day(0), day(1)] : [day(1), day(0)];
  await expect(cell(page, DISENO, closed)).toHaveAttribute("readonly", "");
  await cell(page, DISENO, open).fill("7");
  await cell(page, DISENO, open).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
});

test("dentro de una celda se puede enviar solo una de sus imputaciones", async ({ page }) => {
  const { email, token, diseno } = await employeeWithProject(page);
  for (const hours of ["1", "2"]) {
    await createEntry(page.request, token, { date: day(0), partida_id: diseno.id, hours });
  }
  await login(page, email, PASSWORD);
  await expectHome(page);
  await page.goto(`/?semana=${MONDAY}`);

  await cell(page, DISENO, day(0)).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("checkbox", { name: "Seleccionar la imputación 2" }).check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Enviar seleccionadas (1)" }).click();
  await page.getByRole("button", { name: "Sí, enviar" }).click();
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada en parte");
  expect(await statuses(page, token)).toEqual(["draft", "submitted"]);

  // Espacio marca la celda: solo queda por enviar la que sigue en borrador.
  await cell(page, DISENO, day(0)).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Enviar seleccionadas (1)" })).toBeEnabled();
});

test("una celda seleccionada con un error no deja enviar", async ({ page }) => {
  const { email, token, diseno } = await employeeWithProject(page);
  await createEntry(page.request, token, { date: day(0), partida_id: diseno.id, hours: "1" });
  await login(page, email, PASSWORD);
  await expectHome(page);
  await page.goto(`/?semana=${MONDAY}`);
  await page.getByRole("checkbox", { name: `Seleccionar la fila ${DISENO}` }).check();
  await cell(page, DISENO, day(0)).fill("1,1");
  await page.getByRole("button", { name: "Enviar seleccionadas (1)" }).click();
  await page.getByRole("button", { name: "Sí, enviar" }).click();
  await expect(page.getByText("Corrige antes las celdas seleccionadas")).toBeVisible();
  expect(await statuses(page, token)).toEqual(["draft"]);
});

test("el resumen desglosa por capítulo y partida y reparte la semana entre meses", async ({
  page,
}) => {
  const { email, project, token, diseno, desarrollo } = await employeeWithProject(page);
  const entry = (date: string, partida_id: number, hours: string) =>
    createEntry(page.request, token, { date, partida_id, hours });
  // Semana del lunes 30/11/2026 al domingo 06/12/2026.
  const first = await entry("2026-11-30", diseno.id, "3");
  await entry("2026-12-01", desarrollo.id, "2.5");
  await entry("2026-12-06", diseno.id, "1.25");
  await submitEntries(page.request, token, [first]);

  await login(page, email, PASSWORD);
  await expectHome(page);
  await page.getByRole("link", { name: "Resumen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Resumen de horas");
  await page.goto("/resumen?semana=2026-11-30&mes=2026-11");

  const weekly = page.getByRole("region", { name: "Resumen semanal" });
  await expect(weekly.getByLabel("Estado de la semana")).toHaveText("Enviada en parte");
  await expect(weekly.getByLabel("Total semanal")).toContainText("6,75 / 40,00 h");
  await expect(weekly).toContainText("Enviadas: 3,00 h · En borrador: 3,75 h");
  const rows = weekly
    .getByRole("table", { name: "Horas de la semana por proyecto, capítulo y partida" })
    .getByRole("row");
  await expect(rows).toHaveText([
    /^Proyecto \/ capítulo \/ partida/,
    new RegExp(`^${project.nombre}\\s*6,75 h\\s*3,00 h\\s*3,75 h$`),
    /^1 · TRABAJOS\s*6,75 h\s*3,00 h\s*3,75 h$/,
    /^101 · Diseño\s*4,25 h\s*3,00 h\s*1,25 h$/,
    /^102 · Desarrollo\s*2,50 h\s*0,00 h\s*2,50 h$/,
  ]);

  const monthly = page.getByRole("region", { name: "Resumen mensual" });
  await expect(monthly.getByRole("heading", { level: 2 })).toHaveText("Noviembre de 2026");
  await expect(monthly.getByLabel("Total mensual")).toContainText("3,00 h");
  await monthly.getByRole("link", { name: "Mes siguiente →" }).click();
  await expect(page).toHaveURL(/mes=2026-12/);
  await expect(monthly.getByRole("heading", { level: 2 })).toHaveText("Diciembre de 2026");
  await expect(monthly.getByLabel("Total mensual")).toContainText("3,75 h");
  // La semana del resumen semanal se conserva al cambiar de mes.
  await expect(weekly.getByLabel("Total semanal")).toContainText("6,75 / 40,00 h");
});

test("un empleado no abre la pantalla de envíos", async ({ page }) => {
  const { email } = await employeeWithProject(page);
  await login(page, email, PASSWORD);
  await expectHome(page);
  await expect(page.getByRole("link", { name: "Envíos" })).toHaveCount(0);
  await page.goto("/admin/envios");
  await expect(page).toHaveURL(/\/$/);
});
