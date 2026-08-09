import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { fixtureSlugs, testPool } from "./test-database";

test("admin configures collection, reviews evidence and keeps candidate as draft", async ({ page, context }, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now()}`.toLowerCase();
  const userId = randomUUID();
  let sourceId: string | undefined;
  let runId: string | undefined;
  let candidateId: string | undefined;
  let draftId: string | undefined;
  try {
    const auth = await context.request.post("/api/test/session", { data: { token: `discovery-${suffix}`, user: { id: userId, email: `e2e-discovery-${suffix}@example.test`, name: `Discovery ${suffix}`, globalRole: "ADMIN" } } });
    expect(auth.ok()).toBe(true);
    await testPool.query(`insert into "DiscoverySettings" (id,"publicationMode","aiVerificationMode","minimumSecondCheckDelayMs","pastWindowDays","futureWindowDays","maxPagesPerRun","maxPagesPerDomain","createdAt","updatedAt") values ('global','ALL_AS_DRAFT','MANUAL',60000,1,180,20,5,now(),now()) on conflict (id) do update set "publicationMode"='ALL_AS_DRAFT',"aiVerificationMode"='MANUAL',"updatedAt"=now()`);

    await page.goto("/admin/coleta/configuracoes");
    await expect(page.getByRole("heading", { name: "Configurações da coleta" })).toBeVisible();
    await expect(page.getByLabel("Política de publicação")).toHaveValue("ALL_AS_DRAFT");
    await page.getByLabel("Política de publicação").selectOption("AUTO_PUBLISH_FULLY_VERIFIED");
    await page.getByLabel("Confirmação para modo automático").fill("CONFIRMAR");
    await page.getByRole("button", { name: "Salvar configuração" }).click();
    await expect(page.getByRole("status")).toContainText("AUTO_PUBLISH_FULLY_VERIFIED");
    await page.getByLabel("Política de publicação").selectOption("ALL_AS_DRAFT");
    await page.getByLabel("Confirmação para modo automático").fill("");
    await page.getByRole("button", { name: "Salvar configuração" }).click();
    await expect(page.getByRole("status")).toContainText("ALL_AS_DRAFT");

    await page.goto("/admin/coleta/fontes");
    await page.getByLabel("Nome").first().fill(`Fonte E2E ${suffix}`);
    await page.getByLabel("URL pública").fill(`https://example.com/events-${suffix}`);
    await page.getByLabel("Estabelecimento").first().selectOption({ label: "E2E Venue Alpha" });
    await page.getByRole("button", { name: "Cadastrar fonte" }).click();
    await expect(page.getByRole("status")).toContainText("salva");
    sourceId = (await testPool.query<{ id: string }>(`select id from "AgendaSource" where name=$1`, [`Fonte E2E ${suffix}`])).rows[0]?.id;
    expect(sourceId).toBeTruthy();
    const venue = (await testPool.query<{ id: string }>(`select id from "Venue" where slug=$1`, [fixtureSlugs.venues[0]])).rows[0]!;
    runId = randomUUID(); candidateId = randomUUID(); draftId = randomUUID();
    await testPool.query(`insert into "CrawlRun" (id,"venueId","agendaSourceId","triggeredById",status,"dryRun","startedAt","completedAt","pagesAttempted","pagesFetched","candidatesFound","createdAt","updatedAt") values ($1,$2,$3,$4,'COMPLETED',false,now(),now(),1,1,1,now(),now())`, [runId, venue.id, sourceId, userId]);
    await testPool.query(`insert into "EventCandidate" (id,"crawlRunId","venueId",status,title,"normalizedTitle","startAt",timezone,"canonicalUrl","overallConfidence","fullyVerified","secondCheckStatus","warnings","createdAt","updatedAt") values ($1,$2,$3,'READY_FOR_REVIEW',$4,'evento discovery e2e',now()+interval '10 days','America/Sao_Paulo',$5,100,true,'MATCHED','[]',now(),now())`, [candidateId, runId, venue.id, `Evento Discovery ${suffix}`, `https://example.com/events-${suffix}`]);
    await testPool.query(`insert into "ExtractedEventField" (id,"candidateId","fieldName",value,status,confidence,"sourceUrl","sourceType","extractionMethod",evidence,"extractedAt") values ($1,$2,'title',$3,'CONFIRMED',100,$4,'OFFICIAL_WEBSITE','JSON_LD','JSON-LD.name',now())`, [randomUUID(), candidateId, JSON.stringify(`Evento Discovery ${suffix}`), `https://example.com/events-${suffix}`]);
    await testPool.query(`insert into "ImportedEventDraft" (id,"agendaSourceId","venueId",title,"normalizedTitle","startAt",timezone,"isFree",confidence,status,"sourceUrl","createdAt","updatedAt") values ($1,$2,$3,$4,'evento discovery e2e',now()+interval '10 days','America/Sao_Paulo',true,1,'PENDING_REVIEW',$5,now(),now())`, [draftId, sourceId, venue.id, `Evento Discovery ${suffix}`, `https://example.com/events-${suffix}`]);
    await testPool.query(`update "EventCandidate" set "draftId"=$1 where id=$2`, [draftId, candidateId]);

    await page.goto(`/admin/coleta/candidatos/${candidateId}`);
    await expect(page.getByRole("heading", { name: `Evento Discovery ${suffix}` })).toBeVisible();
    await expect(page.getByText("JSON-LD.name")).toBeVisible();
    await expect(page.getByText("A verificação com IA auxilia")).toBeVisible();
    await expect(page.getByRole("link", { name: "Abrir rascunho editorial" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect((await testPool.query<{ count: number }>(`select count(*)::int as count from "Event" where title=$1`, [`Evento Discovery ${suffix}`])).rows[0]?.count).toBe(0);
  } finally {
    if (candidateId) await testPool.query(`delete from "EventCandidate" where id=$1`, [candidateId]);
    if (draftId) await testPool.query(`delete from "ImportedEventDraft" where id=$1`, [draftId]);
    if (runId) await testPool.query(`delete from "CrawlRun" where id=$1`, [runId]);
    if (sourceId) await testPool.query(`delete from "AgendaSource" where id=$1`, [sourceId]);
    await testPool.query(`delete from "AuditLog" where "actorUserId"=$1`, [userId]);
    await testPool.query(`update "DiscoverySettings" set "publicationMode"='ALL_AS_DRAFT',"aiVerificationMode"='MANUAL',"updatedById"=null,"updatedAt"=now() where id='global'`);
    await testPool.query(`delete from "User" where id=$1`, [userId]);
  }
});
