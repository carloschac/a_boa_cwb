import path from "node:path";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { expect, test } from "@playwright/test";
import pg from "pg";

dotenv.config({ path: ".env.local" });
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL necessária para E2E");
const pool = new pg.Pool({
  connectionString: databaseUrl.replace(
    "sslmode=require",
    "sslmode=verify-full",
  ),
});

test("admin importa CSV para a fila existente sem duplicar na reconfirmação", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  const schema = await pool.query(
    `select to_regclass('"CsvImport"') as table_name`,
  );
  test.skip(
    !schema.rows[0]?.table_name,
    "Migration 0005 ainda não foi autorizada/aplicada no Neon",
  );
  const suffix = `${testInfo.project.name}-${Date.now()}`,
    userId = randomUUID(),
    token = `csv-${suffix}`,
    email = `admin-csv-${suffix}@aboacwb.local`;
  let importId: string | undefined,
    draftId: string | undefined,
    eventId: string | undefined,
    sourceId: string | undefined;
  try {
    const auth = await context.request.post("/api/test/session", {
      data: {
        token,
        user: {
          id: userId,
          email,
          name: `Admin CSV ${suffix}`,
          globalRole: "ADMIN",
        },
      },
    });
    expect(auth.ok()).toBe(true);
    const template = await context.request.get("/admin/importacoes/template");
    expect(template.ok()).toBe(true);
    expect(await template.text()).toContain(
      "venue_slug,title,description,start_date,start_time,last_entry_date,last_entry_time,end_date,end_time,timezone,price_min,price_max,is_free,has_open_bar,open_bar_description,open_bar_start_date,open_bar_start_time,open_bar_end_date,open_bar_end_time,external_url,source_url,tags",
    );
    await page.goto("/admin/importacoes/nova");
    const legacyCsv = readFileSync(
      path.resolve("tests/fixtures/csv/mixed.csv"),
      "utf8",
    ).replaceAll("Evento válido", `Evento válido ${suffix}`);
    await page
      .locator('input[type="file"]')
      .setInputFiles({
        name: `mixed-${suffix}.csv`,
        mimeType: "text/csv",
        buffer: Buffer.from(legacyCsv),
      });
    await page.getByRole("button", { name: "Enviar e validar" }).click();
    await expect(page).toHaveURL(
      /\/admin\/importacoes\/(?!nova(?:[/?]|$))[^?]+/,
    );
    importId = page.url().match(/importacoes\/([^?]+)/)?.[1];
    expect(importId).toBeTruthy();
    await expect(page.getByText("Estabelecimento inexistente")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Confirmar importação" }).click();
    await expect(page.getByText(/Importação concluída/)).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await pool.query(
              'select id from "CsvImportRow" where "csvImportId"=$1 and "importedDraftId" is not null',
              [importId],
            )
          ).rowCount,
      )
      .toBe(1);
    const drafts = await pool.query<{
      id: string;
      hasOpenBar: boolean;
      lastEntryAt: Date | null;
    }>(
      'select d.id,d."hasOpenBar",d."lastEntryAt" from "ImportedEventDraft" d join "CsvImportRow" r on r."importedDraftId"=d.id where r."csvImportId"=$1',
      [importId],
    );
    expect(drafts.rowCount).toBe(1);
    expect(drafts.rows[0]?.hasOpenBar).toBe(false);
    expect(drafts.rows[0]?.lastEntryAt).toBeNull();
    draftId = drafts.rows[0]?.id;
    sourceId = (
      await pool.query<{ agendaSourceId: string }>(
        'select "agendaSourceId" from "CsvImport" where id=$1',
        [importId],
      )
    ).rows[0]?.agendaSourceId;
    await page.goto("/admin/revisao-eventos");
    await expect(page.getByText("CSV", { exact: true })).toBeVisible();
    await page.goto(`/admin/revisao-eventos/${draftId}`);
    await page
      .getByRole("button", { name: "Aprovar como novo e publicar" })
      .click();
    await expect
      .poll(async () => {
        const r = await pool.query<{ publishedEventId: string }>(
          'select "publishedEventId" from "ImportedEventDraft" where id=$1',
          [draftId],
        );
        return r.rows[0]?.publishedEventId;
      })
      .toBeTruthy();
    eventId = (
      await pool.query<{ publishedEventId: string }>(
        'select "publishedEventId" from "ImportedEventDraft" where id=$1',
        [draftId],
      )
    ).rows[0]?.publishedEventId;
    const event = (
      await pool.query<{
        slug: string;
        hasOpenBar: boolean;
        lastEntryAt: Date | null;
      }>(
        'select slug,"hasOpenBar","lastEntryAt" from "Event" where id=$1',
        [eventId],
      )
    ).rows[0];
    if (!event) throw new Error("Evento publicado não encontrado");
    expect(event.hasOpenBar).toBe(false);
    expect(event.lastEntryAt).toBeNull();
    await page.goto(`/eventos/${event.slug}`);
    await expect(
      page.getByRole("heading", { name: `Evento válido ${suffix}` }),
    ).toBeVisible();
    await page.goto(`/admin/importacoes/${importId}`);
    await expect(
      page.getByRole("button", { name: "Confirmar importação" }),
    ).toHaveCount(0);
    expect(
      (
        await pool.query(
          'select id from "CsvImportRow" where "csvImportId"=$1 and "importedDraftId" is not null',
          [importId],
        )
      ).rowCount,
    ).toBe(1);
  } finally {
    if (eventId) await pool.query('delete from "Event" where id=$1', [eventId]);
    await pool.query(
      'delete from "Event" where "createdById"=$1 or "approvedById"=$1',
      [userId],
    );
    if (draftId)
      await pool.query('delete from "ImportedEventDraft" where id=$1', [
        draftId,
      ]);
    await pool.query(
      'delete from "ImportedEventDraft" where "submittedById"=$1',
      [userId],
    );
    if (importId)
      await pool.query('delete from "CsvImport" where id=$1', [importId]);
    if (sourceId)
      await pool.query('delete from "AgendaSource" where id=$1', [sourceId]);
    await pool.query('delete from "CsvImport" where "uploadedById"=$1', [
      userId,
    ]);
    await pool.query('delete from "AgendaSource" where "createdById"=$1', [
      userId,
    ]);
    await pool.query('delete from "AuditLog" where "actorUserId"=$1', [userId]);
    await pool.query('delete from "Session" where "userId"=$1', [userId]);
    await pool.query('delete from "User" where id=$1', [userId]);
  }
});

test("CSV novo preserva limite de entrada e open bar até a publicação", async ({
  page,
  context,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  const userId = randomUUID();
  const auth = await context.request.post("/api/test/session", {
    data: {
      token: `csv-new-${suffix}`,
      user: {
        id: userId,
        email: `admin-csv-new-${suffix}@aboacwb.local`,
        name: `Admin CSV novo ${suffix}`,
        globalRole: "ADMIN",
      },
    },
  });
  expect(auth.ok()).toBe(true);
  const title = `CSV open bar ${suffix}`;
  const header =
    "venue_slug,title,description,start_date,start_time,last_entry_date,last_entry_time,end_date,end_time,timezone,price_min,price_max,is_free,has_open_bar,open_bar_description,open_bar_start_date,open_bar_start_time,open_bar_end_date,open_bar_end_time,external_url,source_url,tags";
  const row = `e2e-venue-alpha,${title},Agenda completa,2027-06-16,20:00,2027-06-16,22:00,2027-06-16,23:00,America/Sao_Paulo,50,,false,true,Bebidas selecionadas,2027-06-16,20:00,2027-06-16,22:00,https://example.com/evento,https://example.com/fonte,`;
  let importId: string | undefined;
  let draftId: string | undefined;
  let eventId: string | undefined;
  try {
    await page.goto("/admin/importacoes/nova");
    await page.locator('input[type="file"]').setInputFiles({
      name: `schedule-${suffix}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(`${header}\n${row}\n`),
    });
    await page.getByRole("button", { name: "Enviar e validar" }).click();
    await expect(page).toHaveURL(
      /\/admin\/importacoes\/(?!nova(?:[/?]|$))[^?]+/,
    );
    importId = page.url().match(/importacoes\/([^?]+)/)?.[1];
    await expect(page.getByText(/Limite: 2027-06-16 22:00/)).toBeVisible();
    await expect(page.getByText("Bebidas selecionadas")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Confirmar importação" }).click();
    await expect(page.getByText(/Importação concluída/)).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await pool.query(
              'select count(*)::int count from "ImportedEventDraft" where title=$1',
              [title],
            )
          ).rows[0]?.count,
      )
      .toBe(1);
    const draft = (
      await pool.query<{
        id: string;
        hasOpenBar: boolean;
        lastEntryAt: Date | null;
      }>(
        `select id,"hasOpenBar","lastEntryAt"
         from "ImportedEventDraft" where title=$1`,
        [title],
      )
    ).rows[0];
    expect(draft?.hasOpenBar).toBe(true);
    expect(draft?.lastEntryAt).toBeTruthy();
    draftId = draft?.id;
    await page.goto(`/admin/revisao-eventos/${draftId}`);
    await page
      .getByRole("button", { name: "Aprovar como novo e publicar" })
      .click();
    await expect
      .poll(
        async () =>
          (
            await pool.query<{ publishedEventId: string | null }>(
              'select "publishedEventId" from "ImportedEventDraft" where id=$1',
              [draftId],
            )
          ).rows[0]?.publishedEventId,
      )
      .toBeTruthy();
    const published = (
      await pool.query<{
        id: string;
        hasOpenBar: boolean;
        isFree: boolean;
        openBarDescription: string | null;
      }>(
        `select e.id,e."hasOpenBar",e."isFree",e."openBarDescription"
         from "Event" e
         join "ImportedEventDraft" d on d."publishedEventId"=e.id
         where d.id=$1`,
        [draftId],
      )
    ).rows[0];
    eventId = published?.id;
    expect(published).toMatchObject({
      hasOpenBar: true,
      isFree: false,
      openBarDescription: "Bebidas selecionadas",
    });
  } finally {
    if (eventId) await pool.query('delete from "Event" where id=$1', [eventId]);
    await pool.query(
      'delete from "Event" where "createdById"=$1 or "approvedById"=$1',
      [userId],
    );
    if (draftId)
      await pool.query('delete from "ImportedEventDraft" where id=$1', [
        draftId,
      ]);
    await pool.query(
      'delete from "ImportedEventDraft" where "submittedById"=$1',
      [userId],
    );
    if (importId)
      await pool.query('delete from "CsvImport" where id=$1', [importId]);
    await pool.query('delete from "CsvImport" where "uploadedById"=$1', [
      userId,
    ]);
    await pool.query('delete from "AgendaSource" where "createdById"=$1', [
      userId,
    ]);
    await pool.query('delete from "AuditLog" where "actorUserId"=$1', [userId]);
    await pool.query('delete from "Session" where "userId"=$1', [userId]);
    await pool.query('delete from "User" where id=$1', [userId]);
  }
});
