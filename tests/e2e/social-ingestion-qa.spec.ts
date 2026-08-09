import { createHash, randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { testPool } from "./test-database";

type Scenario = {
  caption: string;
  mode: "SINGLE_EVENT" | "MULTI_EVENT_SCHEDULE";
  expectedCount: number;
  slideCount: 1 | 2;
};

async function authenticate(context: BrowserContext, suffix: string, userId: string) {
  const response = await context.request.post("/api/test/session", {
    data: {
      token: `social-qa-${suffix}`,
      user: { id: userId, email: `social-qa-${suffix}@example.test`, name: `Social QA ${suffix}`, globalRole: "ADMIN" },
    },
  });
  expect(response.ok()).toBe(true);
}

async function uploadAndAnalyze(page: Page, suffix: string, scenario: Scenario) {
  const detailUrlPattern = /\/admin\/coleta\/social\/(?!importar(?:[/?]|$))[^/?]+(?:\?.*)?$/;
  const fixtures = await createDistinctSlideFixtures(scenario.slideCount);
  await page.goto("/admin/coleta/social/importar");
  await expect(page.getByTestId("test-environment-banner")).toBeVisible();
  await page.locator('input[name="postUrl"]').fill(`https://www.instagram.com/p/${suffix}`);
  await page.locator('input[name="profileHandle"]').fill("@qa_social");
  await page.locator('textarea[name="caption"]').fill(scenario.caption);
  await page.locator('select[name="analysisMode"]').selectOption(scenario.mode);
  await page.locator('input[name="expectedEventCount"]').fill(String(scenario.expectedCount));
  await expect(page.getByRole("status").filter({ hasText: scenario.mode === "SINGLE_EVENT" ? "Claude Haiku 4.5" : "Claude Sonnet" })).toBeVisible();
  await page.locator('input[name="images"]').setInputFiles(fixtures);
  const duplicateError = page.getByText("O carrossel contém imagens duplicadas", { exact: false });
  await page.locator('button[type="submit"]').filter({ hasText: /Enviar/ }).click();
  try {
    const outcome = await Promise.race([
      page.waitForURL(detailUrlPattern, { timeout: 10_000 }).then(() => ({ kind: "navigated" as const })),
      duplicateError.waitFor({ state: "visible", timeout: 10_000 }).then(async () => ({ kind: "upload-error" as const, message: await duplicateError.textContent() })),
    ]);
    if (outcome.kind === "upload-error") throw new Error(`Falha ao criar a importação social: ${outcome.message}`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Falha ao criar")) throw error;
    throw new Error(`Falha ao criar a importação social; URL atual: ${page.url()}`, { cause: error });
  }
  const importId = new URL(page.url()).pathname.match(/^\/admin\/coleta\/social\/([^/]+)$/)?.[1];
  expect(importId).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Resumo" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Progresso da importação" })).toBeVisible();
  const analyzeButton = page.getByRole("button", { name: "Iniciar análise" });
  await analyzeButton.click();
  if (scenario.caption.includes("QA_SLOW_ANALYSIS")) {
    await expect(page.getByRole("button", { name: "Analisando..." })).toBeDisabled();
  }
  await expect(page.getByText("Custo indisponível")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  return importId!;
}

async function createDistinctSlideFixtures(count: 1 | 2) {
  const definitions = [
    { name: "single-event.png", width: 480, height: 640, background: "#191919" },
    { name: "event-detail.png", width: 481, height: 640, background: "#f97316" },
  ].slice(0, count);
  const fixtures = await Promise.all(definitions.map(async (definition) => ({
    name: definition.name,
    mimeType: "image/png" as const,
    buffer: await sharp({ create: { width: definition.width, height: definition.height, channels: 3, background: definition.background } }).png().toBuffer(),
  })));
  const hashes = fixtures.map(({ name, buffer }) => ({
    name,
    hash: createHash("sha256").update(buffer).digest("hex"),
  }));
  if (new Set(hashes.map(({ hash }) => hash)).size !== hashes.length) {
    throw new Error(`Fixture E2E duplicada: ${hashes.map(({ name, hash }) => `${name}=${hash.slice(0, 12)}`).join(", ")}`);
  }
  return fixtures;
}

async function cleanup(importId: string | undefined, userId: string) {
  const imports = await testPool.query<{ id: string; agendaSourceId: string; crawlRunId: string }>(
    `select id,"agendaSourceId","crawlRunId" from "SocialPostImport" where "createdById"=$1`, [userId],
  );
  if (importId && !imports.rows.some((item) => item.id === importId)) {
    throw new Error(`A importação de teste ${importId} não pertence ao usuário controlado ${userId}`);
  }
  if (imports.rows.length) {
    const importIds = imports.rows.map((item) => item.id);
    const sourceIds = imports.rows.map((item) => item.agendaSourceId);
    const crawlRunIds = imports.rows.map((item) => item.crawlRunId);
    const files = await testPool.query<{ originalStoragePath: string }>(
      `select "originalStoragePath" from "SocialPostSlide" where "socialPostImportId"=any($1::text[])`, [importIds],
    );
    await testPool.query(`delete from "ImportedEventDraft" where "agendaSourceId"=any($1::text[])`, [sourceIds]);
    await testPool.query(`delete from "CrawlRun" where id=any($1::text[])`, [crawlRunIds]);
    await testPool.query(`delete from "AgendaSource" where id=any($1::text[])`, [sourceIds]);
    for (const file of files.rows) await rm(path.dirname(file.originalStoragePath), { recursive: true, force: true });
  }
  await testPool.query(`delete from "AuditLog" where "actorUserId"=$1`, [userId]);
  await testPool.query(`delete from "User" where id=$1`, [userId]);
}

test("QA A/D: single event routes to Haiku and unknown cost stays unavailable", async ({ page, context }, testInfo) => {
  const suffix = `qa-a-${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let importId: string | undefined;
  try {
    await authenticate(context, suffix, userId);
    importId = await uploadAndAnalyze(page, suffix, { caption: "QA_SINGLE_VALID QA_SLOW_ANALYSIS", mode: "SINGLE_EVENT", expectedCount: 1, slideCount: 1 });
    await expect(page.getByText("e2e-haiku-4.5-mock", { exact: true })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toContainText("Pronto para revisão");
    await expect(page.getByText("Aprovação em lote bloqueada.")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Mete Fixa" })).toHaveCount(1);
    await page.getByRole("button", { name: "Exibir dados de debug" }).click();
    const debug = page.getByRole("dialog", { name: "Dados de debug da importação" });
    await expect(debug).toBeVisible();
    const debugText = await page.getByLabel("JSON de debug").inputValue();
    expect(debugText).toContain("READY_FOR_REVIEW");
    expect(debugText).not.toMatch(/sk-ant-|postgres(?:ql)?:\/\/|authorization|sessionToken/i);
  } finally {
    await cleanup(importId, userId);
  }
});

test("QA B: multiple schedule routes to Sonnet with independent Sunday hours", async ({ page, context }, testInfo) => {
  const suffix = `qa-b-${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let importId: string | undefined;
  try {
    await authenticate(context, suffix, userId);
    importId = await uploadAndAnalyze(page, suffix, { caption: "Agenda semanal QA", mode: "MULTI_EVENT_SCHEDULE", expectedCount: 4, slideCount: 2 });
    await expect(page.getByText("e2e-sonnet-mock", { exact: true })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toContainText("Pronto para revisão");
    for (const title of ["Mete Fixa", "Giro dos Artistas", "Tangie Mandela", "Baile do Lula e as Dilmetes"]) {
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
    }
    const temporal = await testPool.query<{ title: string; start: string; end: string }>(
      `select e."extractionPayload"->'title'->>'value' title,
              e."extractionPayload"->'startTime'->>'value' start,
              e."extractionPayload"->'endTime'->>'value' end
         from "SocialPostEvent" e where e."socialPostImportId"=$1 order by e."createdAt"`, [importId],
    );
    expect(temporal.rows).toHaveLength(4);
    const sunday = temporal.rows.at(-1);
    expect(sunday).toBeDefined();
    expect({ ...sunday, title: sunday!.title.toLocaleLowerCase("pt-BR") })
      .toEqual({ title: "baile do lula e as dilmetes", start: "18:00", end: "00:00" });
  } finally {
    await cleanup(importId, userId);
  }
});

test("QA E: review warning remains editable without a critical bulk block", async ({ page, context }, testInfo) => {
  const suffix = `qa-e-${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let importId: string | undefined;
  try {
    await authenticate(context, suffix, userId);
    importId = await uploadAndAnalyze(page, suffix, { caption: "QA_REVIEW_ONLY", mode: "SINGLE_EVENT", expectedCount: 1, slideCount: 1 });
    await expect(page.getByRole("heading", { name: /Revisão necessária/ })).toBeVisible();
    await expect(page.getByText("Aprovação em lote bloqueada.")).toHaveCount(0);
    await expect(page.getByText("Editar antes de criar draft")).toBeVisible();
  } finally {
    await cleanup(importId, userId);
  }
});

test("QA C: deterministic Haiku review exposes critical controls but not local artifacts", async ({ page, context }, testInfo) => {
  const suffix = `qa-c-${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let importId: string | undefined;
  try {
    await authenticate(context, suffix, userId);
    importId = await uploadAndAnalyze(page, suffix, { caption: "QA_CRITICAL_REPLAY", mode: "SINGLE_EVENT", expectedCount: 1, slideCount: 2 });
    await expect(page.getByText(/REPROCESSING_RECOMMENDED/).first()).toBeVisible();
    await expect(page.getByText("Aprovação em lote bloqueada.")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Críticos/ })).toBeVisible();
    await page.getByRole("button", { name: "Reprocessar com Sonnet" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("nova chamada ao Claude Sonnet");
    const artifact = await context.request.get("/tmp/anthropic/tangie-haiku-compact-response.json");
    expect(artifact.status()).toBe(404);
  } finally {
    await cleanup(importId, userId);
  }
});
