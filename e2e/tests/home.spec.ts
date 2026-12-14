import { expect, test } from "@playwright/test";

test("sin sesión, la pantalla inicial lleva al login con el título «Imputación de horas»", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Imputación de horas" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Imputación de horas");
});
