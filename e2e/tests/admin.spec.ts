import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { adminToken, createEmployee, createEntry, createProject, submitWeek, tokenFor } from "./api";
import { addDays, login, loginAsAdmin, mondayOf, todayIso, uniqueEmail, uniqueName } from "./helpers";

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
    "print(json.dumps({'title': ws.title, 'rows': rows, 'types': types, 'format': ws['G2'].number_format}, default=str))",
  ].join("\n");
  return JSON.parse(execFileSync(PYTHON, ["-", file], { input: script }).toString());
}

test("el admin ve las horas por enviar de un empleado y le envía la semana", async ({
  page,
  browser,
}) => {
  const nombre = uniqueName("Pendiente");
  const emp = await employee(page, nombre);
  const project = await createProject(page.request, await adminToken(page.request), uniqueName("Panel"), ["Diseño"]);
  const task = project.tasks[0].id;
  await createEntry(page.request, emp.token, { date: LAST_MONDAY, project_id: project.id, task_id: task, hours: "8" });
  await createEntry(page.request, emp.token, {
    date: addDays(LAST_MONDAY, 1),
    project_id: project.id,
    task_id: task,
    hours: "4",
  });

  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Semanas" }).click();
  const filters = page.getByRole("form", { name: "Filtrar semanas" });
  await filters.getByLabel("Estado").selectOption({ label: "Pendientes de enviar" });
  await filters.getByLabel("Usuario").selectOption({ label: `${nombre} (${emp.email})` });
  await filters.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/estado=draft/);

  // Últimas 8 semanas pendientes, también las de 0 h; ninguna futura.
  const rows = page.getByRole("table", { name: "Semanas del equipo" }).getByRole("row");
  await expect(rows).toHaveCount(9); // cabecera + 8
  const current = page.getByRole("row", { name: `${nombre}, semana del ${mondayOf(todayIso())}` });
  await expect(current).toContainText("0,00 / 40,00 h");
  const row = page.getByRole("row", { name: `${nombre}, semana del ${LAST_MONDAY}` });
  await expect(row).toContainText("12,00 / 40,00 h");
  await expect(row).toContainText("Pendiente");

  await row.getByRole("button", { name: "Enviar semana" }).click();
  const confirm = row.getByRole("group", { name: "Confirmar envío" });
  await expect(confirm).toContainText(`¿Enviar la semana de ${nombre} en su nombre? Ha imputado 12,00 de 40,00 h.`);
  await expect(confirm).toContainText("⚠ Queda por debajo de su jornada semanal.");
  await confirm.getByRole("button", { name: "Sí, enviar" }).click();
  await expect(row).toHaveCount(0); // ya no está pendiente
  await expect(rows).toHaveCount(8);

  await filters.getByLabel("Estado").selectOption({ label: "Enviadas" });
  await filters.getByRole("button", { name: "Filtrar" }).click();
  await expect(row).toContainText("Enviada");
  await expect(row).toContainText("Por Administrador (admin)");
  await expect(row.getByRole("button", { name: "Devolver a borrador" })).toBeVisible();

  // El empleado la ve bloqueada.
  const context = await browser.newContext();
  const empPage = await context.newPage();
  await login(empPage, emp.email, PASSWORD);
  await expect(empPage.getByRole("heading", { level: 1 })).toHaveText(`Hola, ${nombre}`);
  await empPage.goto(`/?semana=${LAST_MONDAY}`);
  await expect(empPage.getByLabel("Estado de la semana")).toHaveText("Enviada");
  await expect(empPage.getByRole("form", { name: "Nueva imputación" })).toHaveCount(0);
  await expect(empPage.getByRole("button", { name: "Editar" })).toHaveCount(0);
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
  const [diseno, desarrollo] = project.tasks;
  const add = (token: string, date: string, task_id: number, hours: string, description = "") =>
    createEntry(page.request, token, { date, project_id: project.id, task_id, hours, description });
  await add(emp.token, "2026-11-02", diseno.id, "3", "=HYPERLINK(\"x\")");
  await add(emp.token, "2026-11-03", desarrollo.id, "2.5", "Revisión");
  await add(emp.token, "2026-10-30", diseno.id, "1"); // fuera del rango
  await add(otro.token, "2026-11-02", diseno.id, "1");
  await submitWeek(page.request, emp.token, "2026-11-02");

  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Imputaciones" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Imputaciones del equipo");
  const form = page.getByRole("form", { name: "Filtrar imputaciones" });
  await expect(form.getByLabel("Tarea")).toBeDisabled();
  await form.getByLabel("Desde").fill("2026-11-01");
  await form.getByLabel("Hasta").fill("2026-11-30");
  await form.getByLabel("Usuario").selectOption({ label: `${nombre} (${emp.email})` });
  await form.getByLabel("Proyecto").selectOption({ label: project.nombre });
  // La tarea solo ofrece las del proyecto elegido.
  await expect(form.getByLabel("Tarea").getByRole("option")).toHaveText(["Todas", "Diseño", "Desarrollo"]);
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(new RegExp(`desde=2026-11-01&hasta=2026-11-30&usuario=${emp.id}&proyecto=${project.id}`));

  await expect(page.getByLabel("Total filtrado")).toHaveText("2 imputaciones · 5,50 h");
  const list = page.getByRole("table", { name: "Listado de imputaciones" });
  await expect(list.getByRole("row")).toHaveCount(3);
  await expect(list.getByRole("row").nth(1)).toContainText("02/11/2026");
  await expect(list.getByRole("row").nth(1)).toContainText("Enviada");

  // Consumidas (histórico, todos) frente a estimadas, y lo que entra en el filtro.
  const consumption = page.getByRole("table", { name: "Horas por proyecto y tarea" });
  const designRow = consumption.getByRole("row", { name: /^Diseño/ });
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
  expect(lines[0]).toBe("Fecha;Usuario;Email;Proyecto;Cliente/Departamento;Tarea;Horas;Descripción;Estado de la semana");
  expect(lines).toHaveLength(3);
  expect(lines[1]).toBe(
    `02/11/2026;${nombre};${emp.email};${project.nombre};Cliente E2E;Diseño;3,00;"'=HYPERLINK(""x"")";Enviada`,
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
    "Diseño",
    3,
    '=HYPERLINK("x")',
    "Enviada",
  ]);
  expect(xlsx.types[0][7]).toBe("s"); // texto, no fórmula
  expect(xlsx.format).toBe("0.00");

  // Más filtros: una tarea y el estado de la semana.
  await form.getByLabel("Tarea").selectOption({ label: "Desarrollo" });
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByLabel("Total filtrado")).toHaveText("1 imputación · 2,50 h");
  await form.getByLabel("Tarea").selectOption({ label: "Todas" });
  await form.getByLabel("Usuario").selectOption({ label: "Todos" });
  await form.getByLabel("Estado de la semana").selectOption({ label: "Borrador" });
  await form.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/estado=draft/);
  await expect(page.getByLabel("Total filtrado")).toHaveText("1 imputación · 1,00 h");
});

test("un empleado no abre el panel de imputaciones ni descarga", async ({ page }) => {
  const emp = await employee(page, uniqueName("Sin panel"));
  await login(page, emp.email, PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hola, /);
  await expect(page.getByRole("link", { name: "Imputaciones" })).toHaveCount(0);
  await page.goto("/admin/imputaciones");
  await expect(page).toHaveURL(/\/$/);
  const response = await page.request.get("/admin/imputaciones/exportar?formato=csv", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/$/);
});
