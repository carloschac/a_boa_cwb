import fs from "node:fs";
import path from "node:path";
import { addDays } from "date-fns";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { writeAudit, toAuditJson } from "../src/features/audit/audit";
import {
  hashCsv,
  parseCsvStructure,
  validateCsvRow,
} from "../src/features/csv-import/domain";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL ausente");
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: normalizeDatabaseUrl(connectionString),
  }),
});
const apply = process.argv.includes("--apply");
const csvPath = path.resolve("data/reviewed/events-ready-for-import.csv");
const bytes = new Uint8Array(fs.readFileSync(csvPath));
const fileName = path.basename(csvPath);
const hash = hashCsv(bytes);
const json = (value: unknown) => toAuditJson(value);

async function inspect() {
  const parsed = parseCsvStructure({ name: fileName, type: "text/csv", bytes });
  if (parsed.errors.length)
    throw new Error(`CSV inválido: ${parsed.errors.join("; ")}`);
  const [admin, venues, tags, prior] = await Promise.all([
    prisma.user.findUnique({
      where: { email: "admin.seed@aboacwb.local" },
      select: { id: true, globalRole: true },
    }),
    prisma.venue.findMany({
      select: { id: true, slug: true, status: true },
    }),
    prisma.tag.findMany({
      where: { active: true },
      select: { id: true, slug: true },
    }),
    prisma.csvImport.findFirst({
      where: { fileHash: hash },
      orderBy: { createdAt: "desc" },
      include: {
        rows: {
          include: {
            importedDraft: {
              select: { id: true, title: true, status: true },
            },
          },
          orderBy: { rowNumber: "asc" },
        },
      },
    }),
  ]);
  if (!admin || admin.globalRole !== "ADMIN")
    throw new Error("Administrador do seed ausente");
  const seen = new Map<string, number>();
  const rows = [];
  for (const row of parsed.rows) {
    const checked = validateCsvRow(row.payload, venues, tags);
    let duplicateEventId: string | undefined;
    let duplicateDraftId: string | undefined;
    if (checked.normalized) {
      const key = checked.normalized.deduplicationKey;
      const [event, draft] = await Promise.all([
        prisma.event.findFirst({
          where: { deduplicationKey: key },
          select: { id: true },
        }),
        prisma.importedEventDraft.findFirst({
          where: {
            deduplicationKey: key,
            status: {
              in: [
                "DRAFT",
                "PENDING_REVIEW",
                "POSSIBLE_DUPLICATE",
                "NEEDS_CORRECTION",
              ],
            },
          },
          select: { id: true },
        }),
      ]);
      duplicateEventId = event?.id;
      duplicateDraftId = draft?.id;
      if (seen.has(key)) checked.warnings.push("Duplicata dentro deste CSV");
      if (event || draft)
        checked.warnings.push("Possível duplicata existente");
      seen.set(key, row.rowNumber);
    }
    rows.push({
      ...row,
      checked,
      duplicateEventId,
      duplicateDraftId,
      status: checked.errors.length
        ? ("INVALID" as const)
        : duplicateEventId || duplicateDraftId || checked.warnings.length
          ? ("POSSIBLE_DUPLICATE" as const)
          : ("VALID" as const),
    });
  }
  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "preview",
        fileName,
        bytes: bytes.length,
        hash,
        prior: prior
          ? {
              id: prior.id,
              status: prior.status,
              draftsCreated: prior.draftsCreated,
              drafts: prior.rows.flatMap((row) =>
                row.importedDraft ? [row.importedDraft] : [],
              ),
            }
          : null,
        rows: rows.map((row) => ({
          rowNumber: row.rowNumber,
          venueSlug: row.payload.venue_slug,
          title: row.payload.title,
          status: row.status,
          errors: row.checked.errors,
          warnings: row.checked.warnings,
        })),
      },
      null,
      2,
    ),
  );
  return { admin, prior, rows };
}

async function execute() {
  const checked = await inspect();
  if (!apply) return;
  if (checked.prior?.status === "IMPORTED") {
    console.log(
      JSON.stringify({
        idempotent: true,
        importId: checked.prior.id,
        draftsCreated: checked.prior.draftsCreated,
      }),
    );
    return;
  }
  if (checked.prior)
    throw new Error(
      `Já existe importação ${checked.prior.id} com status ${checked.prior.status}; revisão manual necessária`,
    );
  const selected = checked.rows.filter((row) => row.status === "VALID");
  if (!selected.length) throw new Error("Nenhuma linha válida para importar");
  if (checked.rows.some((row) => row.status === "INVALID"))
    throw new Error("CSV contém linha inválida");
  const now = new Date();
  const result = await prisma.$transaction(
    async (tx) => {
      const importRecord = await tx.csvImport.create({
        data: {
          uploadedById: checked.admin.id,
          originalFileName: fileName,
          originalContent: bytes,
          fileHash: hash,
          status: "READY",
          totalRows: checked.rows.length,
          validRows: selected.length,
          duplicateRows: checked.rows.length - selected.length,
          selectedRows: selected.length,
          validatedAt: now,
          fileExpiresAt: addDays(now, 30),
        },
      });
      await writeAudit(tx, {
        actorUserId: checked.admin.id,
        action: "CSV_UPLOAD",
        entityType: "CsvImport",
        entityId: importRecord.id,
        metadata: { fileName, size: bytes.length, hash },
      });
      await writeAudit(tx, {
        actorUserId: checked.admin.id,
        action: "CSV_VALIDATED",
        entityType: "CsvImport",
        entityId: importRecord.id,
        after: {
          totalRows: checked.rows.length,
          valid: selected.length,
          duplicates: checked.rows.length - selected.length,
        },
      });

      const storedRows = new Map<number, string>();
      for (const row of checked.rows) {
        const created = await tx.csvImportRow.create({
          data: {
            csvImportId: importRecord.id,
            rowNumber: row.rowNumber,
            rawPayload: json(row.payload),
            rawPayloadExpiresAt: addDays(now, 90),
            normalizedPayload: row.checked.normalized
              ? json(row.checked.normalized)
              : undefined,
            status: row.status,
            validationErrors: json(row.checked.errors),
            validationWarnings: json(row.checked.warnings),
            deduplicationKey:
              row.checked.normalized?.deduplicationKey ?? undefined,
            duplicateEventId: row.duplicateEventId,
            duplicateDraftId: row.duplicateDraftId,
            selected: row.status === "VALID",
          },
        });
        storedRows.set(row.rowNumber, created.id);
      }

      const source = await tx.agendaSource.create({
        data: {
          name: `CSV ${fileName} · ${now.toLocaleDateString("pt-BR")}`,
          type: "CSV",
          status: "ACTIVE",
          defaultConfidence: 0.6,
          createdById: checked.admin.id,
        },
      });
      const drafts = [];
      for (const row of selected) {
        const normalized = row.checked.normalized!;
        const draft = await tx.importedEventDraft.create({
          data: {
            agendaSourceId: source.id,
            venueId: normalized.venueId,
            submittedById: checked.admin.id,
            title: normalized.title,
            normalizedTitle: normalized.normalizedTitle,
            description: normalized.description,
            startAt: normalized.startAt,
            endAt: normalized.endAt,
            lastEntryAt: normalized.lastEntryAt,
            hasOpenBar: normalized.hasOpenBar,
            openBarDescription: normalized.openBarDescription,
            openBarStartAt: normalized.openBarStartAt,
            openBarEndAt: normalized.openBarEndAt,
            timezone: normalized.timezone,
            priceMin: normalized.priceMin,
            priceMax: normalized.priceMax,
            isFree: normalized.isFree,
            externalUrl: normalized.externalUrl,
            sourceUrl: normalized.sourceUrl,
            confidence: 0.6,
            rawPayload: json(row.payload),
            rawPayloadExpiresAt: addDays(now, 90),
            status: "PENDING_REVIEW",
            deduplicationKey: normalized.deduplicationKey,
            validationIssues: json(row.checked.warnings),
            tagData: json(normalized.tags),
            submittedAt: now,
          },
        });
        await tx.csvImportRow.update({
          where: { id: storedRows.get(row.rowNumber)! },
          data: { status: "IMPORTED", importedDraftId: draft.id },
        });
        await tx.draftReviewHistory.create({
          data: {
            draftId: draft.id,
            actorUserId: checked.admin.id,
            action: "CSV_IMPORT",
            toStatus: "PENDING_REVIEW",
          },
        });
        await writeAudit(tx, {
          actorUserId: checked.admin.id,
          action: "CSV_DRAFT_CREATE",
          entityType: "ImportedEventDraft",
          entityId: draft.id,
          metadata: {
            csvImportId: importRecord.id,
            rowNumber: row.rowNumber,
          },
        });
        drafts.push({ id: draft.id, title: draft.title, status: draft.status });
      }
      await tx.csvImport.update({
        where: { id: importRecord.id },
        data: {
          agendaSourceId: source.id,
          status: "IMPORTED",
          draftsCreated: drafts.length,
          confirmedAt: now,
        },
      });
      await writeAudit(tx, {
        actorUserId: checked.admin.id,
        action: "CSV_CONFIRM",
        entityType: "CsvImport",
        entityId: importRecord.id,
        metadata: { draftsCreated: drafts.length, sourceId: source.id },
      });
      return { importId: importRecord.id, sourceId: source.id, drafts };
    },
    { timeout: 60_000 },
  );
  console.log(JSON.stringify({ applied: result }, null, 2));
}

execute()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
