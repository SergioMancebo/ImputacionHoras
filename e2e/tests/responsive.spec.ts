import { expect, test, type Page } from "@playwright/test";

import { adminToken, createEmployee, createEntry, createProject, tokenFor } from "./api";
import { ADMIN_EMAIL, cell, expectHome, login, loginAsAdmin, addDays, mondayOf, saveStatus, todayIso, uniqueEmail, uniqueName } from "./helpers";

/** Ancho de un móvil típico: ninguna pantalla debe desplazarse en horizontal. */
test.use({ viewport: { width: 390, height: 844 } });

/** Espera a que la página termine de cargar y comprueba que no desborda en ancho. */
async function expectNoHorizontalOverflow(page: Page, table?: string) {
  await expect(page.getByText("Cargando…")).toHaveCount(0);
  if (table) {
    await expect(page.getByRole("table", { name: table }).getByRole("row").nth(1)).toBeVisible();
  }
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${page.url()} mide ${scrollWidth}px de ancho`).toBeLessThanOrEqual(innerWidth);
}

test("en móvil, las pantallas de admin y de empleado no desbordan en ancho", async ({
  page,
  request,
}) => {
  // Datos con nombres largos para que las tablas tengan contenido realista.
  const admin = await adminToken(request);
  const email = uniqueEmail("movil-con-un-email-bastante-largo");
  const password = "movil-pass-1";
  await createEmployee(request, admin, email, password, "Empleada Con Nombre Largo De Prueba");
  const project = await createProject(request, admin, uniqueName("Proyecto móvil de nombre largo"), [
    "Análisis funcional detallado",
  ]);
  const today = todayIso();
  const token = await tokenFor(request, email, password);
  await createEntry(request, token, {
    date: today,
    partida_id: project.partidas[0].id,
    hours: "2.5",
    description: "Revisión de la maqueta con el cliente y notas de seguimiento",
  });

  await loginAsAdmin(page);
  await expectNoHorizontalOverflow(page);
  await page.goto("/admin/usuarios");
  await expectNoHorizontalOverflow(page, "Usuarios");
  await page.goto(`/admin/proyectos?proyecto=${project.id}`);
  await page.getByRole("button", { name: "1 · TRABAJOS" }).click();
  await expectNoHorizontalOverflow(page, "Partidas de 1 · TRABAJOS");
  await page.goto(`/admin/envios?desde=${today}&hasta=${today}`);
  await expectNoHorizontalOverflow(page, "Imputaciones para enviar o devolver");
  await page.goto(`/admin/imputaciones?desde=${today}&hasta=${today}`);
  await expectNoHorizontalOverflow(page, "Listado de imputaciones");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await login(page, email, password);
  await expectHome(page);
  await expectNoHorizontalOverflow(page, "Matriz semanal de horas");

  // Un día cada vez: se ve el de hoy y se cambia con las tarjetas de arriba.
  const partida = "101 Análisis funcional detallado";
  const other = addDays(mondayOf(today), today === mondayOf(today) ? 1 : 0);
  await expect(cell(page, partida, today)).toHaveValue("2,50");
  await expect(cell(page, partida, other)).toBeHidden();
  await page
    .getByRole("region", { name: "Resumen de la semana" })
    .getByRole("button")
    .nth(today === mondayOf(today) ? 1 : 0)
    .click();
  await expect(cell(page, partida, today)).toBeHidden();
  await cell(page, partida, other).fill("1,25");
  await cell(page, partida, other).blur();
  await expect(saveStatus(page)).toHaveText("✓ Guardado");

  // El detalle y el buscador de partidas caben en la pantalla.
  await page.getByRole("button", { name: new RegExp(`^Detalle y nota de ${partida}`) }).nth(
    today === mondayOf(today) ? 1 : 0,
  ).click();
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Ver semana entera" }).click();
  await expect(cell(page, partida, today)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.goto("/resumen");
  await expectNoHorizontalOverflow(page, "Semanas del mes");
});

test("tras un login fallido se conserva el email y se vacía la contraseña", async ({ page }) => {
  await login(page, ADMIN_EMAIL, "contraseña-incorrecta");

  await expect(page.locator("form").getByRole("alert")).toHaveText("Email o contraseña incorrectos");
  await expect(page.getByLabel("Email")).toHaveValue(ADMIN_EMAIL);
  await expect(page.getByLabel("Contraseña")).toHaveValue("");
});
