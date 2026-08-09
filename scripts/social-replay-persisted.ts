import dotenv from "dotenv";
import pg from "pg";
import { buildSocialDebugText } from "../src/features/discovery/social/debug";
import { replaySocialProviderResponse } from "../src/features/discovery/social/replay";
import type { SocialEditorialWarning, SocialWarningSeverity } from "../src/features/discovery/social/editorial-validation";

dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  const importId = argument("--import-id");
  if (!importId) throw new Error("Informe --import-id <id>");
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) throw new Error("TEST_DATABASE_URL não configurada");
  const target = new URL(connectionString);
  if (target.pathname.slice(1) !== "testdb") throw new Error("REPLAY_PERSISTED_REFUSED_NON_TESTDB");

  const pool = new pg.Pool({ connectionString: connectionString.replace("sslmode=require", "sslmode=verify-full") });
  try {
    const query = await pool.query<{
      id: string;
      profileHandle: string;
      publishedAt: Date | null;
      timezone: string;
      updatedAt: Date;
      processedAt: Date | null;
      analysisSummary: unknown;
      runId: string;
      result: unknown;
    }>(`
      select i.id, i."profileHandle", i."publishedAt", i.timezone, i."updatedAt", i."processedAt",
             i."analysisSummary", r.id "runId", r.result
        from "SocialPostImport" i
        join lateral (
          select id, result from "SocialExtractionRun"
           where "socialPostImportId" = i.id and status = 'PASSED'
           order by "createdAt" desc limit 1
        ) r on true
       where i.id = $1
    `, [importId]);
    const row = query.rows[0];
    if (!row) throw new Error("Importação ou execução PASSED não encontrada no testdb");
    const stored = object(row.result);
    const compactResponse = stored.compactResponse;
    if (!compactResponse) throw new Error("SocialExtractionRun.result.compactResponse ausente");
    const replay = replaySocialProviderResponse(compactResponse, { publishedAt: row.publishedAt, timezone: row.timezone });
    const beforeWarnings = storedWarnings(stored.editorialResult, row.analysisSummary);
    const afterWarnings = replay.editorialWarnings;
    const afterCounts = warningCounts(afterWarnings);
    const debug = JSON.parse(buildSocialDebugText({ updatedAt: row.updatedAt, processedAt: row.processedAt, extractedAt: row.processedAt })) as Record<string, unknown>;
    const meteFixa = replay.result.events.find((event) => event.temporaryId === "ev1_mete_fixa" || event.title.value?.toLocaleLowerCase("pt-BR") === "mete fixa");
    const manualReviewKeys = new Set(afterWarnings.filter((item) => item.severity !== "INFO").map((item) => `${item.eventId ?? "general"}:${item.field ?? item.code}`));

    console.log("MODE=LOCAL_PERSISTED_RESPONSE_REPLAY");
    console.log("DATABASE_NAME=testdb");
    console.log("EXTERNAL_CALLS=0");
    console.log("PERSIST=false");
    console.log("PUBLICATIONS=0");
    console.log("REPLAY_REPORT=" + JSON.stringify({
      source: { importId: row.id, runId: row.runId, profileHandle: row.profileHandle, compactResponseSource: "SocialExtractionRun.result.compactResponse" },
      validation: { compact: replay.compactValidation, editorial: replay.editorialValidation },
      before: { counts: warningCounts(beforeWarnings), warnings: beforeWarnings },
      after: { counts: afterCounts, warnings: afterWarnings },
      meteFixa: meteFixa ? { title: meteFixa.title, editionNumber: meteFixa.editionNumber ?? null, performers: meteFixa.performers, lastEntryTime: meteFixa.lastEntryTime, hasOpenBar: meteFixa.hasOpenBar, openBarDescription: meteFixa.openBarDescription } : null,
      promotionDescription: replay.result.generalInformation.promotionDescription ?? null,
      entryPolicy: replay.result.generalInformation.regra_portaria ?? replay.result.generalInformation.politica_entrada ?? replay.result.generalInformation.entryPolicy ?? null,
      debugDates: debug,
      manualCorrectionsOrReviews: manualReviewKeys.size,
    }, null, 2));
  } finally {
    await pool.end();
  }
}

function argument(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function storedWarnings(editorialResult: unknown, analysisSummary: unknown): SocialEditorialWarning[] {
  const summaryWarnings = object(analysisSummary).warnings;
  const structured = Array.isArray(summaryWarnings) ? summaryWarnings.flatMap(parseStructuredWarning) : [];
  if (structured.length) return structured;
  const strings = object(editorialResult).warnings;
  if (!Array.isArray(strings)) return [];
  return strings.flatMap((value) => {
    if (typeof value !== "string") return [];
    const match = value.match(/^\[(CRITICAL|REVIEW|INFO):([^\]]+)\]\s*(.*)$/u);
    return match ? [{ severity: match[1] as SocialWarningSeverity, code: match[2]!, message: match[3]!, eventId: null, field: null }] : [];
  });
}

function parseStructuredWarning(value: unknown): SocialEditorialWarning[] {
  const item = object(value);
  const severity = item.severity;
  if (severity !== "CRITICAL" && severity !== "REVIEW" && severity !== "INFO") return [];
  if (typeof item.code !== "string" || typeof item.message !== "string") return [];
  return [{ severity, code: item.code, message: item.message, eventId: typeof item.eventId === "string" ? item.eventId : null, field: typeof item.field === "string" ? item.field : null }];
}

function warningCounts(warnings: SocialEditorialWarning[]) {
  return { CRITICAL: warnings.filter((item) => item.severity === "CRITICAL").length, REVIEW: warnings.filter((item) => item.severity === "REVIEW").length, INFO: warnings.filter((item) => item.severity === "INFO").length };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha no replay persistido");
  process.exit(1);
});
