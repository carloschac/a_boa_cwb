import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { expect, test } from "@playwright/test";
import pg from "pg";

dotenv.config({ path: ".env.local" });
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error("TEST_DATABASE_URL necessária para o E2E da Etapa 4");
const pool = new pg.Pool({
  connectionString: databaseUrl.replace(
    "sslmode=require",
    "sslmode=verify-full",
  ),
});
const one = async <T>(sql: string, values: unknown[] = []) =>
  (await pool.query<T & pg.QueryResultRow>(sql, values)).rows[0];

test("fluxo completo de parceiro, revisão, publicação e revogação", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  const partnerId = randomUUID(),
    adminId = randomUUID(),
    partnerEmail = `partner-${suffix}@aboacwb.local`,
    adminEmail = `admin-${suffix}@aboacwb.local`;
  const venues = await pool.query<{ id: string; name: string }>(
    `select id,name from "Venue"
     where slug in ('e2e-venue-alpha','e2e-venue-beta')
     order by slug`,
  );
  const venue = venues.rows[testInfo.project.name === "mobile" ? 1 : 0];
  if (!venue)
    throw new Error("São necessários dois estabelecimentos publicados");
  const partnerToken = `partner-${suffix}`,
    adminToken = `admin-${suffix}`;
  const users = {
    partner: {
      id: partnerId,
      email: partnerEmail,
      name: `Parceiro ${suffix}`,
      globalRole: "USER" as const,
    },
    admin: {
      id: adminId,
      email: adminEmail,
      name: `Admin ${suffix}`,
      globalRole: "ADMIN" as const,
    },
  };
  const authenticate = async (
    token: string,
    user: typeof users.partner | typeof users.admin = token === partnerToken
      ? users.partner
      : users.admin,
  ) => {
    await context.clearCookies();
    const response = await context.request.post("/api/test/session", {
      data: { token, user },
    });
    if (!response.ok())
      throw new Error(
        `Fixture de sessão falhou: ${response.status()} ${await response.text()}`,
      );
  };
  let claimId: string | undefined,
    membershipId: string | undefined,
    draftId: string | undefined,
    eventId: string | undefined,
    sourceId: string | undefined;
  try {
    await authenticate(partnerToken);
    await page.goto("/api/auth/session");
    await expect(page.locator("body")).toContainText(partnerEmail);
    await page.goto("/parceiro/reivindicar");
    await page.locator('select[name="venueId"]').selectOption(venue.id);
    await page
      .locator('select[name="relationshipType"]')
      .selectOption("MANAGER");
    await page
      .locator('textarea[name="justification"]')
      .fill(
        "Sou responsável pela agenda e operação deste estabelecimento fictício.",
      );
    await page
      .locator('textarea[name="evidence"]')
      .fill("https://example.com/evidencia-ficticia");
    await page.getByRole("button", { name: "Enviar reivindicação" }).click();
    await expect(page).toHaveURL(/\/parceiro\/reivindicacoes/);
    claimId = (
      await one<{ id: string }>(
        'select id from "VenueClaim" where "claimantUserId"=$1 and "venueId"=$2 and status=\'PENDING\'',
        [partnerId, venue.id],
      )
    )?.id;
    expect(claimId).toBeTruthy();
    await authenticate(adminToken);
    await page.goto(`/admin/reivindicacoes/${claimId}`);
    await page
      .locator('textarea[name="notes"]')
      .fill("Vínculo validado no teste E2E.");
    await page.getByRole("button", { name: "Aprovar", exact: true }).click();
    await expect
      .poll(async () =>
        one<{ id: string }>(
          'select id from "VenueMembership" where "venueId"=$1 and "userId"=$2',
          [venue.id, partnerId],
        ),
      )
      .not.toBeUndefined();
    membershipId = (
      await one<{ id: string }>(
        'select id from "VenueMembership" where "venueId"=$1 and "userId"=$2',
        [venue.id, partnerId],
      )
    )?.id;
    await authenticate(partnerToken);
    await page.goto("/parceiro");
    await expect(page.getByText(venue.name)).toBeVisible();
    await page.goto(`/parceiro/estabelecimentos/${venue.id}/eventos/novo`);
    await page.locator('input[name="title"]').fill(`Evento E2E ${suffix}`);
    await page
      .locator('textarea[name="description"]')
      .fill("Descrição inicial para revisão.");
    await page
      .locator('input[name="startLocal"]')
      .fill("2027-06-16T20:00");
    await page
      .locator('input[name="lastEntryLocal"]')
      .fill("2027-06-16T22:00");
    await page.locator('input[name="endLocal"]').fill("2027-06-16T23:00");
    await page.locator('input[name="hasOpenBar"]').check();
    await page
      .locator('textarea[name="openBarDescription"]')
      .fill("Bebidas selecionadas");
    await page
      .locator('input[name="openBarStartLocal"]')
      .fill("2027-06-16T20:00");
    await page
      .locator('input[name="openBarEndLocal"]')
      .fill("2027-06-16T22:00");
    await page.locator('input[name="isFree"]').check();
    await page
      .locator('input[name="sourceUrl"]')
      .fill("https://example.com/fonte-ficticia");
    await page.getByRole("button", { name: "Enviar para revisão" }).click();
    await expect
      .poll(async () =>
        one<{ id: string; agendaSourceId: string }>(
          'select id,"agendaSourceId" from "ImportedEventDraft" where "submittedById"=$1 order by "createdAt" desc limit 1',
          [partnerId],
        ),
      )
      .not.toBeUndefined();
    const draft = await one<{ id: string; agendaSourceId: string }>(
      'select id,"agendaSourceId" from "ImportedEventDraft" where "submittedById"=$1 order by "createdAt" desc limit 1',
      [partnerId],
    );
    draftId = draft?.id;
    sourceId = draft?.agendaSourceId;
    expect(draftId).toBeTruthy();
    await authenticate(adminToken);
    await page.goto(`/admin/revisao-eventos/${draftId}`);
    await page
      .locator('textarea[name="reason"]')
      .fill("Inclua mais detalhes na descrição.");
    await page.locator('input[name="fields"]').fill("description");
    await page.getByRole("button", { name: "Devolver para correção" }).click();
    await expect
      .poll(
        async () =>
          (
            await one<{ status: string }>(
              'select status from "ImportedEventDraft" where id=$1',
              [draftId],
            )
          )?.status,
      )
      .toBe("NEEDS_CORRECTION");
    await authenticate(partnerToken);
    await page.goto(`/parceiro/rascunhos/${draftId}`);
    await page
      .locator('textarea[name="description"]')
      .fill("Descrição corrigida e detalhada para publicação.");
    await page.getByRole("button", { name: "Salvar e reenviar" }).click();
    await expect
      .poll(
        async () =>
          (
            await one<{ status: string }>(
              'select status from "ImportedEventDraft" where id=$1',
              [draftId],
            )
          )?.status,
      )
      .toBe("PENDING_REVIEW");
    await authenticate(adminToken);
    await page.goto(`/admin/revisao-eventos/${draftId}`);
    await page
      .getByRole("button", { name: "Aprovar como novo e publicar" })
      .click();
    await expect
      .poll(
        async () =>
          (
            await one<{ status: string }>(
              'select status from "ImportedEventDraft" where id=$1',
              [draftId],
            )
          )?.status,
      )
      .toBe("PUBLISHED");
    eventId = (
      await one<{ publishedEventId: string }>(
        'select "publishedEventId" from "ImportedEventDraft" where id=$1',
        [draftId],
      )
    )?.publishedEventId;
    const event = await one<{
      slug: string;
      title: string;
      hasOpenBar: boolean;
      lastEntryAt: Date | null;
      openBarDescription: string | null;
    }>(
      'select slug,title,"hasOpenBar","lastEntryAt","openBarDescription" from "Event" where id=$1',
      [eventId],
    );
    if (!event) throw new Error("Evento publicado não encontrado");
    expect(event.hasOpenBar).toBe(true);
    expect(event.lastEntryAt).toBeTruthy();
    expect(event.openBarDescription).toBe("Bebidas selecionadas");
    await page.goto(`/eventos/${event.slug}`);
    await expect(
      page.getByRole("heading", { name: event.title }),
    ).toBeVisible();
    await expect(
      page.locator("span").filter({ hasText: /^Open bar$/ }),
    ).toBeVisible();
    await page.goto(`/admin/estabelecimentos/${venue.id}/representantes`);
    const row = page.locator("tr", { hasText: users.partner.name });
    await row.locator('select[name="status"]').selectOption("REVOKED");
    await row.getByRole("button", { name: "Salvar" }).click();
    await authenticate(partnerToken);
    await page.goto(`/parceiro/estabelecimentos/${venue.id}/eventos/novo`);
    await expect(page).toHaveURL(/\/parceiro\?error=/);
  } finally {
    if (eventId) await pool.query('delete from "Event" where id=$1', [eventId]);
    if (draftId)
      await pool.query('delete from "ImportedEventDraft" where id=$1', [
        draftId,
      ]);
    if (sourceId)
      await pool.query('delete from "AgendaSource" where id=$1', [sourceId]);
    if (membershipId)
      await pool.query('delete from "VenueMembership" where id=$1', [
        membershipId,
      ]);
    if (claimId)
      await pool.query('delete from "VenueClaim" where id=$1', [claimId]);
    await pool.query('delete from "AuditLog" where "actorUserId" in ($1,$2)', [
      partnerId,
      adminId,
    ]);
    await pool.query('delete from "Session" where "userId" in ($1,$2)', [
      partnerId,
      adminId,
    ]);
    await pool.query('delete from "User" where id in ($1,$2)', [
      partnerId,
      adminId,
    ]);
  }
});
