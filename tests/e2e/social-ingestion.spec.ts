import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { testPool } from "./test-database";

test("admin imports and reviews a social carousel without publishing", async ({ page, context }, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let importId: string | undefined;
  try {
    const auth = await context.request.post("/api/test/session", { data: { token: `social-${suffix}`, user: { id: userId, email: `e2e-social-${suffix}@example.test`, name: `Social ${suffix}`, globalRole: "ADMIN" } } });
    expect(auth.ok()).toBe(true);
    const weekly = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#111111" } }).png().toBuffer();
    const detail = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#f97316" } }).png().toBuffer();

    await page.goto("/admin/coleta/social/importar");
    await expect(page.getByTestId("test-environment-banner")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Importar carrossel social" })).toBeVisible();
    await expect(page.getByRole("note")).toBeVisible();
    await page.locator('input[name="postUrl"]').fill(`https://www.instagram.com/p/${suffix}`);
    await page.locator('input[name="profileHandle"]').fill("@tangieunderclub");
    await page.locator('input[name="publishedAt"]').fill("2026-08-05");
    await page.locator('textarea[name="caption"]').fill("Agenda semanal para revisão administrativa. Link da bio.");
    await page.getByLabel(/Imagens do carrossel/).setInputFiles([
      { name: "weekly-schedule.png", mimeType: "image/png", buffer: weekly },
      { name: "mete-fixa.png", mimeType: "image/png", buffer: detail },
    ]);
    await expect(page.getByLabel("Preview dos slides").getByRole("img")).toHaveCount(2);
    await page.locator('form button[type="submit"]').last().click();
    await expect(page.getByRole("heading", { name: /@tangieunderclub/ })).toBeVisible();
    importId = page.url().match(/social\/([^?]+)/)?.[1];
    expect(importId).toBeTruthy();
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByRole("heading", { name: "Mete Fixa" })).toBeVisible();
    await expect(page.locator("strong", { hasText: "Tangie Under Club" })).toBeVisible();
    await expect(page.locator("dd", { hasText: "e2e-sonnet-mock" })).toBeVisible();
    await expect(page.getByText("Custo indisponível")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Slide 1 .* WEEKLY_SCHEDULE/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Slide 2 .* EVENT_DETAIL/ })).toBeVisible();
    await page.getByRole("button", { name: "Criar drafts" }).click();
    await expect.poll(async () => Number((await testPool.query(`select count(*)::int drafts from "ImportedEventDraft" where "rawPayload"->>'socialPostImportId'=$1`, [importId])).rows[0]?.drafts ?? 0)).toBe(4);
    const result = await testPool.query<{ drafts: number; published: number; mediaApproved: number }>(`select (select count(*)::int from "ImportedEventDraft" where "rawPayload"->>'socialPostImportId'=$1) drafts, (select count(*)::int from "Event" where title='Mete Fixa') published, (select count(*)::int from "MediaCandidate" m join "SocialPostSlide" s on s.id=m."socialPostSlideId" where s."socialPostImportId"=$1 and m.status='APPROVED') "mediaApproved"`, [importId]);
    expect(result.rows[0]).toEqual({ drafts: 4, published: 0, mediaApproved: 0 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  } finally {
    await page.close();
    if (importId) {
      const storagePath = await cleanupSocialImport(importId);
      if (storagePath) await rm(path.dirname(storagePath), { recursive: true, force: true });
    }
    await testPool.query(`delete from "AuditLog" where "actorUserId"=$1`, [userId]);
    await testPool.query(`delete from "User" where id=$1`, [userId]);
  }
});

async function cleanupSocialImport(importId: string): Promise<string | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const client = await testPool.connect();
    try {
      await client.query("begin");
      const sources = await client.query<{ agendaSourceId: string; crawlRunId: string }>(`select "agendaSourceId","crawlRunId" from "SocialPostImport" where id=$1`, [importId]);
      const source = sources.rows[0];
      if (!source) {
        await client.query("commit");
        return null;
      }
      const files = await client.query<{ originalStoragePath: string | null }>(`select "originalStoragePath" from "SocialPostSlide" where "socialPostImportId"=$1 limit 1`, [importId]);
      await client.query(`delete from "ImportedEventDraft" where "agendaSourceId"=$1`, [source.agendaSourceId]);
      await client.query(`delete from "SocialPostImport" where id=$1`, [importId]);
      await client.query(`delete from "CrawlRun" where id=$1`, [source.crawlRunId]);
      await client.query(`delete from "AgendaSource" where id=$1`, [source.agendaSourceId]);
      await client.query("commit");
      return files.rows[0]?.originalStoragePath ?? null;
    } catch (error) {
      await client.query("rollback");
      const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : null;
      if (code !== "40P01" || attempt === 3) throw error;
      await delay(150 * (attempt + 1));
    } finally {
      client.release();
    }
  }
  return null;
}
