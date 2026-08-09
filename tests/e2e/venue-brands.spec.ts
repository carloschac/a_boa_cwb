import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { fixtureSlugs, testPool } from "./test-database";

test("admin manages a brand and imports an event for only one branch", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  const suffix = `${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  const brandSlug = `janela-bar-${suffix}`;
  const prudenteSlug = `janela-prudente-${suffix}`;
  const secondSlug = `janela-segunda-${suffix}`;
  const title = `Evento unidade ${suffix}`;
  let brandId: string | undefined;
  let prudenteId: string | undefined;
  let secondId: string | undefined;
  let importId: string | undefined;
  let draftId: string | undefined;
  let eventId: string | undefined;
  let sourceId: string | undefined;

  try {
    const auth = await context.request.post("/api/test/session", {
      data: {
        token: `brand-${suffix}`,
        user: {
          id: userId,
          email: `brand-${suffix}@aboacwb.local`,
          name: `Admin marca ${suffix}`,
          globalRole: "ADMIN",
        },
      },
    });
    expect(auth.ok()).toBe(true);

    await page.goto("/admin/marcas");
    await page.locator('input[name="name"]').fill(`Janela Bar ${suffix}`);
    await page.locator('input[name="slug"]').fill(brandSlug);
    await page
      .locator('input[name="websiteUrl"]')
      .fill("https://janelabar.com.br/");
    await page.getByRole("button", { name: "Concluir cadastro" }).click();
    await expect.poll(async () => (await testPool.query('select id from "VenueBrand" where slug=$1', [brandSlug])).rowCount).toBe(1);
    brandId = (
      await testPool.query<{ id: string }>(
        'select id from "VenueBrand" where slug=$1',
        [brandSlug],
      )
    ).rows[0]?.id;
    expect(brandId).toBeTruthy();

    const [city, neighborhood, category] = await Promise.all([
      testPool.query<{ id: string }>('select id from "City" where slug=$1', [
        fixtureSlugs.city,
      ]),
      testPool.query<{ id: string }>(
        'select id from "Neighborhood" where slug=$1',
        [fixtureSlugs.neighborhood],
      ),
      testPool.query<{ id: string }>(
        'select id from "Category" where slug=$1',
        [fixtureSlugs.category],
      ),
    ]);
    const createBranch = async (
      name: string,
      branchName: string,
      slug: string,
      address: string,
    ) => {
      await page.goto(`/admin/estabelecimentos?brandId=${brandId}`);
      await page.locator('input[name="name"]').fill(name);
      await page.locator('input[name="slug"]').fill(slug);
      await page.locator('select[name="brandId"]').selectOption(brandId!);
      await page.locator('input[name="branchName"]').fill(branchName);
      await page.locator('select[name="cityId"]').selectOption(city.rows[0]!.id);
      await page
        .locator('select[name="neighborhoodId"]')
        .selectOption(neighborhood.rows[0]!.id);
      await page
        .locator('select[name="categoryId"]')
        .selectOption(category.rows[0]!.id);
      await page.locator('input[name="addressLine"]').fill(address);
      await page.locator('select[name="status"]').selectOption("PUBLISHED");
      await page.getByRole("button", { name: "Concluir cadastro" }).click();
      await expect.poll(async () => (await testPool.query('select id from "Venue" where slug=$1', [slug])).rowCount).toBe(1);
    };
    await createBranch(
      `Janela Bar Prudente ${suffix}`,
      "Prudente",
      prudenteSlug,
      "Alameda Prudente de Moraes, 1295",
    );
    await createBranch(
      `Janela Bar Segunda ${suffix}`,
      "Segunda",
      secondSlug,
      "Rua Fixture, 200",
    );
    const units = await testPool.query<{ id: string; slug: string }>(
      'select id,slug from "Venue" where "brandId"=$1 order by slug',
      [brandId],
    );
    prudenteId = units.rows.find((row) => row.slug === prudenteSlug)?.id;
    secondId = units.rows.find((row) => row.slug === secondSlug)?.id;
    expect(units.rowCount).toBe(2);

    await page.goto(`/admin/marcas/${brandId}`);
    await expect(page.getByText(`Janela Bar Prudente ${suffix}`)).toBeVisible();
    await expect(page.getByText(`Janela Bar Segunda ${suffix}`)).toBeVisible();

    await page.goto(`/explorar?q=${encodeURIComponent(`Janela Bar ${suffix}`)}`);
    await expect(
      page.getByRole("link", { name: `Janela Bar Prudente ${suffix}` }).first(),
    ).toBeVisible();

    const csv = [
      "venue_slug,title,description,start_date,start_time,end_date,end_time,timezone,price_min,price_max,is_free,external_url,source_url,tags",
      `${prudenteSlug},${title},,2026-08-20,20:00,,,America/Sao_Paulo,,,false,,,`,
    ].join("\n");
    await page.goto("/admin/importacoes/nova");
    await page.locator('input[type="file"]').setInputFiles({
      name: "venue-brand.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
    });
    await page.getByRole("button", { name: "Enviar e validar" }).click();
    await expect(page).toHaveURL(
      /\/admin\/importacoes\/(?!nova(?:[/?]|$))[^?]+/,
    );
    importId = page.url().match(/importacoes\/([^?]+)/)?.[1];
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Confirmar importação" }).click();
    await expect(page.getByText(/Importação concluída/)).toBeVisible();

    const draft = await testPool.query<{
      id: string;
      venueId: string;
      agendaSourceId: string;
    }>(
      'select id,"venueId","agendaSourceId" from "ImportedEventDraft" where title=$1',
      [title],
    );
    draftId = draft.rows[0]?.id;
    sourceId = draft.rows[0]?.agendaSourceId;
    expect(draft.rows[0]?.venueId).toBe(prudenteId);
    expect(draft.rows[0]?.venueId).not.toBe(secondId);
    await page.goto(`/admin/revisao-eventos/${draftId}`);
    await page
      .getByRole("button", { name: "Aprovar como novo e publicar" })
      .click();
    await expect
      .poll(
        async () =>
          (
            await testPool.query<{
              id: string;
              venueId: string;
            }>(
              `select e.id,e."venueId"
               from "Event" e
               join "ImportedEventDraft" d on d."publishedEventId"=e.id
               where d.id=$1`,
              [draftId],
            )
          ).rows[0],
      )
      .toMatchObject({ venueId: prudenteId });
    const published = (
      await testPool.query<{ id: string; venueId: string }>(
        `select e.id,e."venueId"
         from "Event" e
         join "ImportedEventDraft" d on d."publishedEventId"=e.id
         where d.id=$1`,
        [draftId],
      )
    ).rows[0];
    eventId = published?.id;
    expect(published?.venueId).not.toBe(secondId);

    await page.goto("/estabelecimentos/e2e-venue-alpha");
    await expect(
      page.getByRole("heading", { name: "E2E Venue Alpha" }),
    ).toBeVisible();
  } finally {
    if (eventId)
      await testPool.query('delete from "Event" where id=$1', [eventId]);
    if (draftId)
      await testPool.query('delete from "ImportedEventDraft" where id=$1', [
        draftId,
      ]);
    await testPool.query(
      'delete from "ImportedEventDraft" where "submittedById"=$1',
      [userId],
    );
    if (importId)
      await testPool.query('delete from "CsvImport" where id=$1', [importId]);
    await testPool.query('delete from "CsvImport" where "uploadedById"=$1', [
      userId,
    ]);
    if (sourceId)
      await testPool.query('delete from "AgendaSource" where id=$1', [sourceId]);
    await testPool.query(
      'delete from "AgendaSource" where "createdById"=$1',
      [userId],
    );
    for (const id of [prudenteId, secondId].filter(Boolean))
      await testPool.query('delete from "Venue" where id=$1', [id]);
    if (brandId)
      await testPool.query('delete from "VenueBrand" where id=$1', [brandId]);
    await testPool.query('delete from "AuditLog" where "actorUserId"=$1', [
      userId,
    ]);
    await testPool.query('delete from "Session" where "userId"=$1', [userId]);
    await testPool.query('delete from "User" where id=$1', [userId]);
  }
});
