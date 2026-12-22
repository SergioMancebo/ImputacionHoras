import { expect, type Page, test } from "@playwright/test";

import {
  adminToken,
  createEmployee,
  createEntry,
  createProject,
  savedEntries,
  setPartidaActive,
  submitEntries,
  tokenFor,
} from "./api";
import {
  addDays,
  addRow,
  cell,
  expectHome,
  login,
  mondayOf,
  saveStatus,
  todayIso,
  uniqueEmail,
  uniqueName,
} from "./helpers";

const PASSWORD = "semana-pass-1";
const MONDAY = addDays(mondayOf(todayIso()), -7);
const day = (n: number) => addDays(MONDAY, n);
const DISENO = "101 Diseño";
const DESARROLLO = "102 Desarrollo";

/** Empleado y proyecto propios de cada prueba, creados por API. */
async function setup(page: Page) {
  const request = page.request;
  const admin = await adminToken(request);
  const email = uniqueEmail("semana");
  await createEmployee(request, admin, email, PASSWORD);
  const project = await createProject(request, admin, uniqueName("Proyecto"), [
    "Diseño",
    "Desarrollo",
    "Pruebas",
  ]);
  const token = await tokenFor(request, email, PASSWORD);
  return { project, email, token, admin };
}

async function openWeek(page: Page, email: string, monday = MONDAY) {
  await login(page, email, PASSWORD);
  await expectHome(page);
  await page.goto(`/?semana=${monday}`);
  await expect(page.getByLabel("Ir a la fecha")).toHaveValue(monday);
}

const pill = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "Resumen de la semana" })
    .getByRole("button", { name: new RegExp(`^${name}`) });

test("se guarda solo al salir de la celda, con coma o con punto, y suma los totales", async ({
  page,
}) => {
  const { project, email, token } = await setup(page);
  await openWeek(page, email);

  // Capítulo y descripción se rellenan al elegir el código.
  await addRow(page, project.nombre, "101");
  const row = page.getByRole("row", { name: DISENO });
  await expect(row).toContainText("Diseño");
  await expect(row).toContainText("1 · TRABAJOS");
  await expect(cell(page, DISENO, day(0))).toBeFocused();

  await page.keyboard.type("2,5");
  await page.keyboard.press("Tab");
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  await expect(cell(page, DISENO, day(0))).toHaveValue("2,50");
  await expect(cell(page, DISENO, day(1))).toBeFocused();
  await page.keyboard.type("1.75");
  await page.keyboard.press("Tab");
  await addRow(page, project.nombre, "102");
  await cell(page, DESARROLLO, day(0)).fill("8");
  await cell(page, DESARROLLO, day(0)).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");

  await expect(page.getByLabel(`Subtotal ${project.nombre}`)).toHaveText("12,25");
  await expect(page.getByLabel("Total semanal")).toContainText("12,25");
  await expect(pill(page, "lunes")).toHaveAccessibleName(/10,50 de 8,00 h\. Supera la jornada/);
  await expect(pill(page, "martes")).toHaveAccessibleName(/1,75 de 8,00 h\. Incompleto/);
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "101", "2.50", "", "draft"],
    [day(0), "102", "8.00", "", "draft"],
    [day(1), "101", "1.75", "", "draft"],
  ]);

  // Sigue ahí al recargar; se cambia escribiendo encima y se borra vaciándola.
  await page.reload();
  await cell(page, DISENO, day(1)).fill("3");
  await cell(page, DISENO, day(0)).fill("");
  await cell(page, DISENO, day(0)).blur();
  await expect(page.getByLabel("Total semanal")).toContainText("11,00");
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "102", "8.00", "", "draft"],
    [day(1), "101", "3.00", "", "draft"],
  ]);
});

test("un valor que no es múltiplo de 0,25 se queda en rojo y no se guarda", async ({ page }) => {
  const { project, email, token } = await setup(page);
  await openWeek(page, email);
  await addRow(page, project.nombre, "101");
  const monday = cell(page, DISENO, day(0));

  await monday.fill("2,3");
  await monday.blur();
  await expect(monday).toHaveAttribute("aria-invalid", "true");
  await expect(monday).toHaveValue("2,3");
  await expect(saveStatus(page)).toHaveText("⚠ 1 sin guardar");
  await expect(page.getByRole("list", { name: "Celdas sin guardar" })).toContainText(
    "«2,3» Usa ,25 ,50 o ,75",
  );
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([]);

  await monday.fill("2,25");
  await monday.blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  await expect(monday).not.toHaveAttribute("aria-invalid", "true");

  // Lo que rechaza el backend tampoco se pierde.
  await addRow(page, project.nombre, "102");
  const other = cell(page, DESARROLLO, day(0));
  await other.fill("22");
  await other.blur();
  await expect(page.getByRole("list", { name: "Celdas sin guardar" })).toContainText(
    "Con estas horas el día pasaría de 24 h",
  );
  await expect(other).toHaveValue("22");
});

test("varias imputaciones de la misma partida y día, cada una con su nota", async ({ page }) => {
  const { project, email, token } = await setup(page);
  await createEntry(page.request, token, {
    date: day(0),
    partida_id: project.partidas[0].id,
    hours: "2",
  });
  await openWeek(page, email);
  const monday = cell(page, DISENO, day(0));

  // F2 abre el detalle con el foco en la nota; se guarda al salir.
  await monday.focus();
  await page.keyboard.press("F2");
  const panel = page.getByRole("dialog", { name: /^Imputaciones de 101 · lunes/ });
  await expect(panel.getByLabel("Nota de la imputación 1")).toBeFocused();
  await page.keyboard.type("Por la mañana");
  await panel.getByLabel("Horas de la imputación nueva").fill("1,5");
  await panel.getByLabel("Nota de la imputación nueva").fill("Por la tarde");
  await panel.getByRole("button", { name: "Añadir" }).click();
  await expect(panel.getByLabel("Horas de la imputación 2")).toHaveValue("1,50");
  await expect(panel.getByLabel("Horas de la imputación nueva")).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(monday).toBeFocused();

  // La celda enseña la suma y ya no se escribe encima.
  await expect(monday).toHaveValue("3,50");
  await expect(monday).toHaveAttribute("readonly", "");
  await monday.hover();
  await expect(page.getByRole("tooltip")).toHaveText(/2,00 h Por la mañana\s*1,50 h Por la tarde/);
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "101", "2.00", "Por la mañana", "draft"],
    [day(0), "101", "1.50", "Por la tarde", "draft"],
  ]);

  // Al borrar una, la celda vuelve a ser editable.
  await monday.click();
  const first = panel.getByRole("listitem", { name: "Imputación 1" });
  await first.getByRole("button", { name: "Borrar" }).click();
  await first.getByRole("button", { name: "¿Borrar?" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(monday).toHaveValue("1,50");
  await expect(monday).not.toHaveAttribute("readonly", "");
});

test("la nota escrita antes que las horas se guarda con ellas", async ({ page }) => {
  const { project, email, token } = await setup(page);
  await openWeek(page, email);
  await addRow(page, project.nombre, "101");
  await page.keyboard.press("F2");
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Nota de la imputación nueva").fill("Replanteo");
  await page.keyboard.press("Escape");
  await expect(cell(page, DISENO, day(0))).toBeFocused();
  await page.keyboard.type("4");
  await page.keyboard.press("Tab");
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "101", "4.00", "Replanteo", "draft"],
  ]);
});

test("se puede imputar en días futuros", async ({ page }) => {
  const { project, email, token } = await setup(page);
  const next = addDays(mondayOf(todayIso()), 7);
  await openWeek(page, email, next);
  await addRow(page, project.nombre, "101");
  await cell(page, DISENO, addDays(next, 4)).fill("8");
  await cell(page, DISENO, addDays(next, 4)).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, next)).toEqual([
    [addDays(next, 4), "101", "8.00", "", "draft"],
  ]);
});

test("Enter baja, las flechas mueven y las horas esperan a que se elija la partida", async ({
  page,
}) => {
  const { project, email, token } = await setup(page);
  await openWeek(page, email);
  await addRow(page, project.nombre, "101");
  await addRow(page, project.nombre, "102");

  await cell(page, DISENO, day(0)).focus();
  await page.keyboard.type("1");
  await page.keyboard.press("Enter");
  await expect(cell(page, DESARROLLO, day(0))).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(cell(page, DESARROLLO, day(1))).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(cell(page, DISENO, day(1))).toBeFocused();

  // En la fila vacía del proyecto se escriben las horas antes que el código.
  const blank = `Fila nueva de ${project.nombre}`;
  await cell(page, blank, day(2)).fill("5");
  await cell(page, blank, day(2)).blur();
  await expect(page.getByText("Elige la partida para guardar estas horas")).toBeVisible();
  const picker = page.getByRole("combobox", { name: `Partida de ${blank}` });
  await picker.fill("prueb");
  await page.getByRole("option", { name: "103 Pruebas" }).click();
  await expect(cell(page, "103 Pruebas", day(2))).toHaveValue("5,00");
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "101", "1.00", "", "draft"],
    [day(2), "103", "5.00", "", "draft"],
  ]);
});

test("al cambiar el código de una fila, sus horas y notas pasan a la partida nueva", async ({
  page,
}) => {
  const { project, email, token } = await setup(page);
  const partida_id = project.partidas[0].id;
  await createEntry(page.request, token, { date: day(0), partida_id, hours: "2", description: "A" });
  await createEntry(page.request, token, { date: day(3), partida_id, hours: "3" });
  await openWeek(page, email);

  const picker = page.getByRole("combobox", { name: `Cambiar la partida ${DISENO}` });
  await picker.fill("102");
  await picker.press("Enter");
  await expect(cell(page, DESARROLLO, day(3))).toHaveValue("3,00");
  await expect(page.getByRole("row", { name: DISENO })).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText("✓ Guardado");
  expect(await savedEntries(page.request, token, MONDAY)).toEqual([
    [day(0), "102", "2.00", "A", "draft"],
    [day(3), "102", "3.00", "", "draft"],
  ]);
});

test("una partida inactiva no se ofrece, pero lo ya imputado se corrige", async ({ page }) => {
  const { project, email, token, admin } = await setup(page);
  await createEntry(page.request, token, {
    date: day(0),
    partida_id: project.partidas[0].id,
    hours: "2",
  });
  await setPartidaActive(page.request, admin, project.partidas[0].id, false);
  await openWeek(page, email);

  await expect(page.getByRole("row", { name: DISENO })).toContainText("inactiva");
  await expect(cell(page, DISENO, day(1))).toBeDisabled();
  await cell(page, DISENO, day(0)).fill("3");
  await cell(page, DISENO, day(0)).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");

  await page.getByLabel("Proyecto de Fila nueva 1").selectOption({ label: project.nombre });
  await page.getByRole("combobox", { name: "Partida de Fila nueva 1" }).click();
  await expect(page.getByRole("listbox").getByRole("option")).toHaveText([/102 Desarrollo/, /103 Pruebas/]);
});

test("navegación entre semanas", async ({ page }) => {
  const { email } = await setup(page);
  const current = mondayOf(todayIso());
  await login(page, email, PASSWORD);
  await expectHome(page);

  await page.getByRole("link", { name: "Semana anterior" }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${addDays(current, -7)}$`));
  await page.getByRole("link", { name: "Semana actual" }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${current}$`));
  await page.getByRole("link", { name: "Semana siguiente" }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${addDays(current, 7)}$`));

  await page.goto("/?semana=2026-03-04");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Semana del 2 de marzo de 2026",
  );
  await page.getByLabel("Ir a la fecha").fill("2026-03-11");
  await page.getByRole("button", { name: "Ir", exact: true }).click();
  await expect(page).toHaveURL(/semana=2026-03-11$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("9 de marzo de 2026");
});

test("lo enviado se ve con candado; en la misma celda se puede añadir otra", async ({ page }) => {
  const { project, email, token } = await setup(page);
  const id = await createEntry(page.request, token, {
    date: day(0),
    partida_id: project.partidas[0].id,
    hours: "4",
    description: "Hecho",
  });
  await submitEntries(page.request, token, [id]);
  await openWeek(page, email);

  const monday = cell(page, DISENO, day(0));
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada");
  await expect(monday).toHaveAccessibleName(/enviada, bloqueada/);
  await expect(monday).toHaveAttribute("readonly", "");
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  await monday.click();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("Enviada: no se puede modificar.");
  await expect(panel.getByRole("button", { name: "Borrar" })).toHaveCount(0);
  await panel.getByLabel("Horas de la imputación nueva").fill("1");
  await panel.getByLabel("Horas de la imputación nueva").press("Enter");
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(monday).toHaveValue("5,00");
  await expect(page.getByLabel("Estado de la semana")).toHaveText("Enviada en parte");
});
