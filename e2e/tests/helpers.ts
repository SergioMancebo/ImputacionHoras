import { expect, type Locator, type Page } from "@playwright/test";

export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "";
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function loginAsAdmin(page: Page) {
  await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await expectHome(page);
}

/** La pantalla inicial es la matriz de la semana. */
export async function expectHome(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Semana del /);
}

/** Email único por prueba: la BD de e2e es compartida entre pruebas en paralelo. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Fechas ISO "AAAA-MM-DD" en la zona de la empresa, como hace la app. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Europe/Madrid",
  }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function mondayOf(iso: string): string {
  const weekday = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(iso, -weekday);
}

export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** Celda de una partida en un día. El nombre empieza por «101 Diseño, lunes 14/12». */
export function cell(page: Page, partida: string, iso: string): Locator {
  const date = new Date(`${iso}T00:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-ES", { ...options, timeZone: "UTC" }).format(date);
  const day = `${format({ weekday: "long" })} ${format({ day: "2-digit", month: "2-digit" })}`;
  return page
    .getByRole("table", { name: "Matriz semanal de horas" })
    .getByRole("textbox", { name: new RegExp(`^${partida}, ${day}`) });
}

/** Elige proyecto y partida en la primera fila vacía de «Otro proyecto». */
export async function addRow(page: Page, project: string, code: string) {
  await page.getByLabel("Proyecto de Fila nueva 1").selectOption({ label: project });
  const picker = page.getByRole("combobox", { name: "Partida de Fila nueva 1" });
  await picker.fill(code);
  await expect(page.getByRole("option", { name: new RegExp(`^${code} `) })).toBeVisible();
  await picker.press("Enter");
  // El foco pasa a la fila recién elegida.
  await expect(page.locator('input[data-cell^="p"]:focus')).toHaveCount(1);
}

export const saveStatus = (page: Page) => page.getByRole("status", { name: "Guardado" });
