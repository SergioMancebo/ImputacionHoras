import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { adminToken, createEmployee, createEntry, createProject, submitEntries, tokenFor } from "./api";
import { addDays, cell, expectHome, login, loginAsAdmin, mondayOf, todayIso, uniqueEmail, uniqueName } from "./helpers";

const PASSWORD = "panel-pass-1";
const LAST_MONDAY = addDays(mondayOf(todayIso()), -7);
const PYTHON = path.resolve(
  "..",
  "backend",
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);

async function employee(page: Page, nombre: string) {
  const admin = await adminToken(page.request);
  const email = uniqueEmail("panel");
  const user = await createEmployee(page.request, admin, email, PASSWORD, nombre);
  return { email, id: user.id, token: await tokenFor(page.request, email, PASSWORD) };
}

/** Lee un XLSX con openpyxl (el del backend): filas y tipos de algunas celdas. */
function readXlsx(file: string) {
  const script = [
    "import json, sys",
    "from openpyxl import load_workbook",
    // La descarga no tiene extensión: se abre como fichero binario.
    "ws = load_workbook(open(sys.argv[1], 'rb')).active",
    "rows = [[c.value.isoformat() if hasattr(c.value, 'isoformat') else c.value for c in r] for r in ws.iter_rows()]",
    "types = [[c.data_type for c in r] for r in ws.iter_rows(min_row=2)]",
    "print(json.dumps({'title': ws.title, 'rows': rows, 'types': types, 'format': ws['J2'].number_format}, default=str))",
  ].join("\n");
  return JSON.parse(execFileSync(PYTHON, ["-", file], { input: script }).toString());
}

test("el admin envía en nombre de un empleado solo lo seleccionado", async ({ page, browser }) => {
  const nombre = uniqueName("Pendiente");
  const emp = await employee(page, nombre);
  const project = await createProject(page.request, await adminToken(page.request), uniqueName("Panel"), ["Diseño"]);
  const partida_id = project.partidas[0].id;
  await createEntry(page.request, emp.token, { date: LAST_MONDAY, partida_id, hours: "8" });
  await createEntry(page.request, emp.token, { date: addDays(LAST_MONDAY, 1), partida_id, hours: "4" });

  await loginAsAdmin(page);
  await page.goto(`/admin/envios?desde=${LAST_MONDAY}&hasta=${addDays(LAST_MONDAY, 6)}&usuario=${emp.id}`);
  const list = page.getByRole("table", { name: "Imputaciones para enviar o devolver" });
  await expect(list.getByRole("row")).toHaveCount(3);
  const monday = LAST_MONDAY.split("-").reverse().join("/");
  await list.getByRole("checkbox", { name: `Seleccionar ${nombre}, ${monday}, 101` }).check();
  await expect(page.getByRole("button", { name: "Devolver a borrador (0)" })).toBeDisabled();
  await page.getByRole("button", { name: "Enviar seleccionadas (1)" }).click();
  await expect(page.getByRole("group", { name: "Confirmar" })).toContainText("1 imputación (8,00 h)");
  await page.getByRole("button", { name: "Sí, enviar" }).click();
  await expect(page.getByText("1 imputación (8,00 h) → enviadas")).toBeVisible();
  await expect(list.getByRole("row")).toHaveCount(2); // la enviada ya no está pendiente

  const filters = page.getByRole("form", { name: "Filtrar imputaciones" });
  await filters.getByLabel("Estado").selectOption({ label: "Enviadas" });
  await filters.getByRole("button", { name: "Filtrar" }).click();
  await expect(list.getByRole("row").nth(1)).toContainText("por Administrador (admin)");

  // El empleado la ve bloqueada, y la otra no.
  const context = await browser.newContext();
  const empPage = await context.newPage();
  await login(empPage, emp.email, PASSWORD);
  await expectHome(empPage);
  await empPage.goto(`/?semana=${LAST_MONDAY}`);
  await expect(empPage.getByLabel("Estado de la semana")).toHaveText("Enviada en parte");
  await expect(cell(empPage, "101 Diseño", LAST_MONDAY)).toHaveAttribute("readonly", "");
  await expect(cell(empPage, "101 Diseño", addDays(LAST_MONDAY, 1))).toBeEditable();
  await context.close();
});

test("el admin filtra imputaciones, compara con lo estimado y descarga CSV y XLSX", async ({
  page,
}) => {
  const nombre = uniqueName("Filtrada");
  const emp = await employee(page, nombre);
  const otro = await employee(page, uniqueName("Otro"));
  const project = await createProject(page.request, await adminToken(page.request), uniqueName("Export"), [
    "Diseño",
    "Desarrollo",
  ]);
  const [diseno, desarrollo] = project.partidas;
  const add = (token: string, date: string, partida_id: number, hours: string, description = "") =>
    createEntry(page.request, token, { date, partida_id, hours, description });
  const first = await add(emp.token, "2026-11-02", diseno.id, "3", "=HYPERLINK(\"x\")");
  const second = await add(emp.token, "2026-11-03", desarrollo.id, "2.5", "Revisión");
  await add(emp.token, "2026-10-30", diseno.id, "1"); // fuera del rango
  await add(otro.token, "2026-11-02", diseno.id, "1");
  await submitEntries(page.request, emp.token, [first, second]);

  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Imputaciones" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Imputaciones del equipo");
  const form = page.getByRole("form", { name: "Filtrar imputaciones" });
  await expect(form.getByLabel("Capítulo")).toBeDisabled();
  await expect(form.getByLabel("Partida")).toBeDisabled();
  await form.getByLabel("Desde").fill("2026-11-01");
  await form.getByLabel("Hasta").fill("2026-11-30");
  await form.getByLabel("Usuario").selectOption({ label: `${nombre} (${emp.email})` });
  await form.getByLabel("Proyecto").selectOption({ label: project.nombre });
  // El capítulo depende del proyecto, y la partida, del capítulo.
  await expect(form.getByLabel("Capítulo").getByRole("option")).toHaveText(["Todos", "1 · TRABAJOS"]);
  await form.getByLabel("Capítulo").selectOption({ label: "1 · TRABAJOS" });
  await expect(form.getByLabel("Partida").getByRole("option")).toHaveText([
    "Todas",
    "101 · Diseño",
    "102 · Desarrollo",
  ]);
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(new RegExp(`desde=2026-11-01&hasta=2026-11-30&usuario=${emp.id}&proyecto=${project.id}`));

  await expect(page.getByLabel("Total filtrado")).toHaveText("2 imputaciones · 5,50 h");
  const list = page.getByRole("table", { name: "Listado de imputaciones" });
  await expect(list.getByRole("row")).toHaveCount(3);
  await expect(list.getByRole("row").nth(1)).toContainText("02/11/2026");
  await expect(list.getByRole("row").nth(1)).toContainText("Enviada");

  // Consumidas (histórico, todos) frente a estimadas, y lo que entra en el filtro.
  const consumption = page.getByRole("table", { name: "Horas por proyecto, capítulo y partida" });
  const designRow = consumption.getByRole("row", { name: /^101 · Diseño/ });
  await consumption.getByRole("button", { name: "1 · TRABAJOS" }).click();
  await expect(designRow).toHaveText(/Diseño\s*10,00 h\s*5,00 h\s*3,00 h\s*5,00 h\s*50,0 %/);

  // Descargas con los mismos filtros.
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Descargar CSV" }).click(),
  ]);
  expect(csvDownload.suggestedFilename()).toBe("imputaciones_2026-11-01_2026-11-30.csv");
  const csv = readFileSync(await csvDownload.path());
  expect([...csv.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const lines = csv.toString("utf-8").slice(1).trim().split("\r\n");
  expect(lines[0]).toBe("Fecha;Usuario;Email;Proyecto;Cliente/Departamento;Código capítulo;Capítulo;Código partida;Partida;Horas;Descripción;Estado");
  expect(lines).toHaveLength(3);
  expect(lines[1]).toBe(
    `02/11/2026;${nombre};${emp.email};${project.nombre};Cliente E2E;1;TRABAJOS;101;Diseño;3,00;"'=HYPERLINK(""x"")";Enviada`,
  );
  expect(lines[2]).toContain(";Desarrollo;2,50;Revisión;Enviada");

  const [xlsxDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Descargar XLSX" }).click(),
  ]);
  expect(xlsxDownload.suggestedFilename()).toBe("imputaciones_2026-11-01_2026-11-30.xlsx");
  const xlsxPath = await xlsxDownload.path();
  expect(readFileSync(xlsxPath).subarray(0, 2).toString()).toBe("PK"); // un ZIP, como todo XLSX
  const xlsx = readXlsx(xlsxPath);
  expect(xlsx.title).toBe("Imputaciones");
  expect(xlsx.rows).toHaveLength(3);
  expect(xlsx.rows[1]).toEqual([
    "2026-11-02T00:00:00",
    nombre,
    emp.email,
    project.nombre,
    "Cliente E2E",
    "1",
    "TRABAJOS",
    "101",
    "Diseño",
    3,
    '=HYPERLINK("x")',
    "Enviada",
  ]);
  expect(xlsx.types[0][10]).toBe("s"); // texto, no fórmula
  expect(xlsx.format).toBe("0.00");

  // Más filtros: una partida y el estado.
  await form.getByLabel("Partida").selectOption({ label: "102 · Desarrollo" });
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByLabel("Total filtrado")).toHaveText("1 imputación · 2,50 h");
  await form.getByLabel("Partida").selectOption({ label: "Todas" });
  await form.getByLabel("Usuario").selectOption({ label: "Todos" });
  await form.getByLabel("Estado").selectOption({ label: "Borrador" });
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/estado=draft/);
  await expect(page.getByLabel("Total filtrado")).toHaveText("1 imputación · 1,00 h");
});

test("un empleado no abre el panel de imputaciones ni descarga", async ({ page }) => {
  const emp = await employee(page, uniqueName("Sin panel"));
  await login(page, emp.email, PASSWORD);
  await expectHome(page);
  await expect(page.getByRole("link", { name: "Imputaciones" })).toHaveCount(0);
  await page.goto("/admin/imputaciones");
  await expect(page).toHaveURL(/\/$/);
  const response = await page.request.get("/admin/imputaciones/exportar?formato=csv", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/$/);
});
