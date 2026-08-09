import { expect, test, type Page } from "@playwright/test";
import { testPool } from "./test-database";

const host = {
  id: "e2e-personalization-host",
  email: "e2e-host@example.test",
  name: "Host E2E",
  globalRole: "USER" as const,
};

async function authenticate(page: Page) {
  const token = `e2e-token-${Date.now()}`;
  const response = await page.request.post("/api/test/session", {
    data: { token, user: host },
  });
  expect(response.ok()).toBeTruthy();
}

test("preferências, recomendação e favorito", async ({ page }) => {
  await authenticate(page);
  await page.goto("/preferencias");
  await page.getByLabel("Bar E2E").check();
  await page.getByLabel("Música E2E").check();
  await page.getByLabel("Centro E2E").check();
  await page.getByLabel("$$", { exact: true }).check();
  await page.getByRole("button", { name: "Salvar preferências" }).click();
  await expect(page).toHaveURL(/\/para-voce/);
  await expect(
    page.getByRole("heading", { name: "E2E Venue Alpha" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Adicionar aos favoritos" })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Remover dos favoritos" }).first(),
  ).toBeVisible();
  await page.goto("/favoritos");
  await expect(
    page.getByRole("heading", { name: /E2E Venue/ }).first(),
  ).toBeVisible();
});

test("sessão, convidado, voto, veto, roleta e encerramento", async ({
  page,
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL E2E ausente");
  await authenticate(page);
  await page.goto("/grupos/novo");
  await page.getByLabel("Título").fill("Rolê E2E");
  for (const name of [
    "E2E Venue Alpha",
    "E2E Venue Beta",
    "E2E Venue Gamma",
  ])
    await page.getByLabel(new RegExp(name)).check();
  await page.getByLabel("Permitir veto").check();
  await page.getByRole("button", { name: "Criar e compartilhar" }).click();
  await expect(page).toHaveURL(/\/grupos\/[^/]+$/);
  const publicHref = await page
    .getByRole("link", { name: "Abrir página pública" })
    .getAttribute("href");
  expect(publicHref).toContain("/s/");

  const guestContext = await browser.newContext({ baseURL });
  const guest = await guestContext.newPage();
  await guest.goto(new URL(publicHref!, baseURL).pathname);
  await guest.getByLabel("Seu nome").fill("Convidado E2E");
  await guest.getByRole("button", { name: "Entrar na sessão" }).click();
  await guest.getByRole("button", { name: "Votar" }).first().click();
  await expect(
    guest.getByRole("button", { name: "Retirar voto" }),
  ).toBeVisible();
  await guest.getByRole("button", { name: "Vetar" }).last().click();
  await expect(
    guest.getByRole("button", { name: "Retirar veto" }),
  ).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("Olá, Convidado E2E")).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Retirar voto" }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Retirar veto" }),
  ).toBeVisible();
  await expect(guest.locator("body")).not.toContainText(host.email);

  const publicToken = publicHref!.split("/s/")[1]!;
  const participants = await testPool.query(
    `select count(*)::int count from "GroupParticipant" p
     join "GroupSession" s on s.id=p."sessionId"
     where s."publicToken"=$1 and p."displayName"='Convidado E2E'`,
    [publicToken],
  );
  expect(participants.rows[0].count).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "Girar roleta" }).click();
  await expect(page.getByText("Último giro")).toBeVisible();
  await page
    .getByRole("button", { name: "Aceitar resultado e encerrar" })
    .click();
  await expect(page.getByText("Resultado aceito")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("O grupo escolheu")).toBeVisible();
  await expect(guest.getByRole("button", { name: "Votar" })).toHaveCount(0);
  await guestContext.close();
});

test("token inexistente retorna 404 e página pública usa noindex", async ({
  page,
}) => {
  const response = await page.goto("/s/token-inexistente");
  expect(response?.status()).toBe(404);
  const group = await testPool.query<{ publicToken: string }>(
    `select "publicToken" from "GroupSession"
     where "hostUserId"=$1 order by "createdAt" desc limit 1`,
    [host.id],
  );
  if (group.rows[0]) {
    await page.goto(`/s/${group.rows[0].publicToken}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  }
});
