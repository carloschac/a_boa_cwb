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
test.afterAll(async () => pool.end());

test("admin publica eventos com e sem agenda operacional", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  const userId = randomUUID();
  const token = `schedule-${suffix}`;
  const auth = await context.request.post("/api/test/session", {
    data: {
      token,
      user: {
        id: userId,
        email: `admin-schedule-${suffix}@aboacwb.local`,
        name: `Admin Schedule ${suffix}`,
        globalRole: "ADMIN",
      },
    },
  });
  expect(auth.ok()).toBe(true);
  const venue = (
    await pool.query<{ id: string }>(
      `select id from "Venue" where slug='e2e-venue-alpha'`,
    )
  ).rows[0];
  if (!venue) throw new Error("Fixture de estabelecimento ausente");
  const sourceId = randomUUID();
  await pool.query(
    `insert into "AgendaSource"
      (id,"venueId",name,type,status,"defaultConfidence","createdById","createdAt","updatedAt")
     values ($1,$2,$3,'ADMIN_MANUAL','ACTIVE',1,$4,now(),now())`,
    [sourceId, venue.id, `Fonte schedule ${suffix}`, userId],
  );
  const createdIds: string[] = [];
  try {
    await page.goto("/admin/eventos");
    await page.locator('select[name="venueId"]').selectOption(venue.id);
    await page.locator('input[name="title"]').fill(`Festa Open Bar ${suffix}`);
    await page.locator('input[name="slug"]').fill(`festa-open-bar-${suffix}`);
    await page.locator('select[name="status"]').selectOption("PUBLISHED");
    await page.locator('input[name="startLocal"]').fill("2027-06-15T20:00");
    await page
      .locator('input[name="lastEntryLocal"]')
      .fill("2027-06-15T22:00");
    await page.locator('input[name="endLocal"]').fill("2027-06-15T23:00");
    await page.locator('input[name="priceMin"]').fill("50");
    await page.locator('input[name="hasOpenBar"]').check();
    await page
      .locator('textarea[name="openBarDescription"]')
      .fill("Bebidas selecionadas");
    await page
      .locator('input[name="openBarStartLocal"]')
      .fill("2027-06-15T20:00");
    await page
      .locator('input[name="openBarEndLocal"]')
      .fill("2027-06-15T22:00");
    await page
      .locator('select[name="primarySourceId"]')
      .selectOption(sourceId);
    await page.getByRole("button", { name: "Concluir cadastro" }).click();
    await expect.poll(async () => (await pool.query('select id from "Event" where slug=$1', [`festa-open-bar-${suffix}`])).rowCount).toBe(1);
    await expect(page.getByRole("row", { name: new RegExp(`Festa Open Bar ${suffix}`) })).toBeVisible();
    const openBarEvent = (
      await pool.query<{ id: string; slug: string; isFree: boolean }>(
        'select id,slug,"isFree" from "Event" where slug=$1',
        [`festa-open-bar-${suffix}`],
      )
    ).rows[0]!;
    createdIds.push(openBarEvent.id);
    expect(openBarEvent.isFree).toBe(false);

    await page.goto(`/admin/eventos/${openBarEvent.id}`);
    await expect(page.locator('input[name="lastEntryLocal"]')).toHaveValue(
      "2027-06-15T22:00",
    );
    await expect(page.locator('input[name="hasOpenBar"]')).toBeChecked();
    await page.goto(`/eventos/${openBarEvent.slug}`);
    await expect(
      page.locator("span").filter({ hasText: /^Open bar$/ }),
    ).toBeVisible();
    await expect(page.getByText("Aberto agora", { exact: true })).toBeVisible();
    await expect(page.getByText("Bebidas selecionadas")).toBeVisible();

    await page.goto("/admin/eventos");
    await page.locator('select[name="venueId"]').selectOption(venue.id);
    await page.locator('input[name="title"]').fill(`Evento Simples ${suffix}`);
    await page.locator('input[name="slug"]').fill(`evento-simples-${suffix}`);
    await page.locator('select[name="status"]').selectOption("PUBLISHED");
    await page.locator('input[name="startLocal"]').fill("2027-06-15T20:00");
    await page.locator('input[name="endLocal"]').fill("2027-06-15T23:00");
    await page.locator('input[name="isFree"]').check();
    await page
      .locator('select[name="primarySourceId"]')
      .selectOption(sourceId);
    await page.getByRole("button", { name: "Concluir cadastro" }).click();
    await expect.poll(async () => (await pool.query('select id from "Event" where slug=$1', [`evento-simples-${suffix}`])).rowCount).toBe(1);
    await expect(page.getByRole("row", { name: new RegExp(`Evento Simples ${suffix}`) })).toBeVisible();
    const simpleEvent = (
      await pool.query<{ id: string; slug: string }>(
        'select id,slug from "Event" where slug=$1',
        [`evento-simples-${suffix}`],
      )
    ).rows[0]!;
    createdIds.push(simpleEvent.id);
    await page.goto(`/eventos/${simpleEvent.slug}`);
    await expect(page.getByText("Aberto agora", { exact: true })).toBeVisible();
    await expect(page.getByText("Open bar", { exact: true })).toHaveCount(0);
  } finally {
    if (createdIds.length)
      await pool.query('delete from "Event" where id = any($1)', [createdIds]);
    await pool.query('delete from "AgendaSource" where id=$1', [sourceId]);
    await pool.query('delete from "AuditLog" where "actorUserId"=$1', [userId]);
    await pool.query('delete from "Session" where "userId"=$1', [userId]);
    await pool.query('delete from "User" where id=$1', [userId]);
  }
});

test("status temporal usa relógio controlado e suporta meia-noite", async ({
  page,
}, testInfo) => {
  const venue = (
    await pool.query<{ id: string }>(
      `select id from "Venue" where slug='e2e-venue-alpha'`,
    )
  ).rows[0];
  if (!venue) throw new Error("Fixture de estabelecimento ausente");
  const suffix = `${testInfo.project.name}-${Date.now()}`;
  const cases = [
    {
      key: "scheduled",
      label: "Programado",
      start: "2027-06-16T01:30:00.000Z",
      end: "2027-06-16T03:30:00.000Z",
      last: null,
      status: "PUBLISHED",
    },
    {
      key: "starting-soon",
      label: "Começa em breve",
      start: "2027-06-16T00:00:00.000Z",
      end: "2027-06-16T03:00:00.000Z",
      last: null,
      status: "PUBLISHED",
    },
    {
      key: "open",
      label: "Aberto agora",
      start: "2027-06-15T23:00:00.000Z",
      end: "2027-06-16T03:00:00.000Z",
      last: "2027-06-16T02:00:00.000Z",
      status: "PUBLISHED",
    },
    {
      key: "last-entry",
      label: "Últimas entradas",
      start: "2027-06-15T22:00:00.000Z",
      end: "2027-06-16T02:00:00.000Z",
      last: "2027-06-15T23:50:00.000Z",
      status: "PUBLISHED",
    },
    {
      key: "entry-closed",
      label: "Entrada encerrada",
      start: "2027-06-15T22:00:00.000Z",
      end: "2027-06-16T02:00:00.000Z",
      last: "2027-06-15T23:20:00.000Z",
      status: "PUBLISHED",
    },
    {
      key: "ended",
      label: "Encerrado",
      start: "2027-06-15T20:00:00.000Z",
      end: "2027-06-15T23:00:00.000Z",
      last: null,
      status: "PUBLISHED",
    },
    {
      key: "cancelled",
      label: "Cancelado",
      start: "2027-06-15T23:00:00.000Z",
      end: "2027-06-16T02:00:00.000Z",
      last: null,
      status: "CANCELLED",
    },
    {
      key: "overnight",
      label: "Programado",
      start: "2027-06-16T02:00:00.000Z",
      end: "2027-06-16T08:00:00.000Z",
      last: "2027-06-16T05:00:00.000Z",
      status: "PUBLISHED",
    },
  ] as const;
  const ids: string[] = [];
  try {
    for (const item of cases) {
      const id = randomUUID();
      const slug = `e2e-${item.key}-${suffix}`;
      ids.push(id);
      await pool.query(
        `insert into "Event"
          (id,"venueId",title,"normalizedTitle",slug,"startAt","endAt","lastEntryAt",
           timezone,"isFree",status,"deduplicationKey","publishedAt","createdAt","updatedAt")
         values ($1,$2,$3,$4,$5,$6,$7,$8,'America/Sao_Paulo',true,$9,$10,now(),now(),now())`,
        [
          id,
          venue.id,
          `E2E ${item.key} ${suffix}`,
          `e2e ${item.key} ${suffix}`,
          slug,
          item.start,
          item.end,
          item.last,
          item.status,
          `e2e:${item.key}:${suffix}`,
        ],
      );
      await page.goto(`/eventos/${slug}`);
      await expect(page.getByText(item.label, { exact: true })).toBeVisible();
    }
  } finally {
    if (ids.length)
      await pool.query('delete from "Event" where id = any($1)', [ids]);
  }
});
