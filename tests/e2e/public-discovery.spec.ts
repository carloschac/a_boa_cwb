import { expect, test } from "@playwright/test";

test("home, search and public navigation use isolated published fixtures", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Descubra seu próximo rolê/i }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Buscar" }).fill("E2E Venue Alpha");
  await page.getByRole("button", { name: /buscar/i }).click();
  await expect(page).toHaveURL(/\/explorar\?q=E2E(\+|%20)Venue(\+|%20)Alpha/);
  await expect(
    page.getByRole("link", { name: "E2E Venue Alpha" }).first(),
  ).toBeVisible();
});

test("filters persist in URL and isolated venue detail opens", async ({
  page,
}) => {
  await page.goto("/eventos?free=true&date=7days");
  await expect(page).toHaveURL(/free=true/);
  await expect(page.getByText(/resultados?/i).first()).toBeVisible();
  await page.goto("/estabelecimentos/e2e-venue-alpha");
  await expect(
    page.getByRole("heading", { name: "E2E Venue Alpha" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Próximos eventos/i }),
  ).toBeVisible();
});
