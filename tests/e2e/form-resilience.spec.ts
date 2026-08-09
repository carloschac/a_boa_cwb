import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { fixtureSlugs, testPool } from "./test-database";

test("formulário preserva erro, recupera rascunho e cria uma única entidade", async ({ page, context }, testInfo) => {
  test.setTimeout(180_000);
  const suffix = `${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  const slug = `resiliente-${suffix}`;
  let venueId: string | undefined;
  const auth = await context.request.post("/api/test/session", { data: { token: `forms-${suffix}`, user: { id: userId, email: `forms-${suffix}@aboacwb.local`, name: `Admin Forms ${suffix}`, globalRole: "ADMIN" } } });
  expect(auth.ok()).toBe(true);
  const [city, neighborhood] = await Promise.all([
    testPool.query<{ id: string }>('select id from "City" where slug=$1', [fixtureSlugs.city]),
    testPool.query<{ id: string }>('select id from "Neighborhood" where slug=$1', [fixtureSlugs.neighborhood]),
  ]);
  try {
    await page.goto("/admin/estabelecimentos");
    await page.locator('input[name="name"]').fill(`Casa Resiliente ${suffix}`);
    await page.locator('input[name="slug"]').fill(slug);
    await page.locator('textarea[name="description"]').fill("Este texto não pode desaparecer após a validação.");
    await page.locator('select[name="cityId"]').selectOption(city.rows[0]!.id);
    await page.locator('input[name="addressLine"]').fill("Rua da Persistência, 10");
    await page.getByRole("button", { name: "Concluir cadastro" }).click();
    await expect(page.locator('div[role="alert"][tabindex="-1"]')).toContainText("Selecione o bairro do estabelecimento");
    await expect(page.locator('input[name="name"]')).toHaveValue(`Casa Resiliente ${suffix}`);
    await expect(page.locator('textarea[name="description"]')).toHaveValue("Este texto não pode desaparecer após a validação.");
    await expect(page.getByText(/Salvo às|Rascunho salvo/)).toBeVisible({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByRole("dialog", { name: "Você tem um rascunho salvo" })).toBeVisible();
    await page.getByRole("button", { name: "Continuar rascunho" }).click();
    await expect(page.locator('input[name="name"]')).toHaveValue(`Casa Resiliente ${suffix}`);
    await page.locator('select[name="neighborhoodId"]').selectOption(neighborhood.rows[0]!.id);
    await page.getByRole("button", { name: "Concluir cadastro" }).click();
    await expect.poll(async () => (await testPool.query('select id from "Venue" where slug=$1', [slug])).rowCount).toBe(1);
    await expect(page.getByRole("row", { name: new RegExp(`Casa Resiliente ${suffix}`) })).toBeVisible();
    const created = await testPool.query<{ id: string }>('select id from "Venue" where slug=$1', [slug]);
    expect(created.rowCount).toBe(1);
    venueId = created.rows[0]?.id;
  } finally {
    if (venueId) await testPool.query('delete from "Venue" where id=$1', [venueId]);
    await testPool.query('delete from "AuditLog" where "actorUserId"=$1', [userId]);
    await testPool.query('delete from "Session" where "userId"=$1', [userId]);
    await testPool.query('delete from "User" where id=$1', [userId]);
  }
});

test("descarte exige confirmação e conflito entre abas não sobrescreve", async ({ page, context }, testInfo) => {
  test.setTimeout(180_000);
  const suffix = `${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  const auth = await context.request.post("/api/test/session", { data: { token: `conflict-${suffix}`, user: { id: userId, email: `conflict-${suffix}@aboacwb.local`, name: `Admin Conflict ${suffix}`, globalRole: "ADMIN" } } });
  expect(auth.ok()).toBe(true);
  try {
    await page.goto("/admin/marcas");
    await page.locator('input[name="name"]').fill(`Marca temporária ${suffix}`);
    await page.getByRole("button", { name: "Descartar rascunho" }).click();
    await page.getByRole("button", { name: "Continuar editando" }).click();
    await expect(page.locator('input[name="name"]')).toHaveValue(`Marca temporária ${suffix}`);
    await page.getByRole("button", { name: "Salvar rascunho", exact: true }).click();
    await expect(page.getByText(/Salvo às|Rascunho salvo/)).toBeVisible({ timeout: 15_000 });

    const second = await context.newPage();
    await second.goto("/admin/marcas");
    await second.getByRole("button", { name: "Continuar rascunho" }).click();
    await second.locator('input[name="name"]').fill(`Alteração aba dois ${suffix}`);
    await second.getByRole("button", { name: "Salvar rascunho", exact: true }).click();
    await expect(second.getByText(/Salvo às/)).toBeVisible({ timeout: 15_000 });
    await page.locator('input[name="name"]').fill(`Alteração obsoleta ${suffix}`);
    await page.getByRole("button", { name: "Salvar rascunho", exact: true }).click();
    await expect(page.getByText(/Conflito detectado/)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('input[name="name"]')).toHaveValue(`Alteração obsoleta ${suffix}`);
    await page.getByRole("button", { name: "Descartar rascunho" }).click();
    await page.getByRole("button", { name: "Descartar definitivamente" }).click();
    await expect(page.locator('input[name="name"]')).toHaveValue("");
    await second.close();
  } finally {
    await testPool.query('delete from "AuditLog" where "actorUserId"=$1', [userId]);
    await testPool.query('delete from "Session" where "userId"=$1', [userId]);
    await testPool.query('delete from "User" where id=$1', [userId]);
  }
});
