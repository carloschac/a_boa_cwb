"use server";

import { addDays } from "date-fns";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit, toAuditJson } from "@/features/audit/audit";
import { parseCsvStructure, hashCsv, validateCsvRow } from "./domain";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getPrisma } from "@/lib/db/prisma";
import { withMessage } from "@/features/admin/form-utils";
import { normalizeEventTitle } from "@/features/ingestion/services/create-imported-event-draft";
import { generateDeduplicationKey } from "@/features/events/event-domain";

const detail = (id: string) => `/admin/importacoes/${id}`;
const json = (value: unknown) => toAuditJson(value);

export async function uploadCsv(formData: FormData) {
  const admin = await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File))
    redirect(
      withMessage(
        "/admin/importacoes/nova",
        "error",
        "Selecione um arquivo CSV",
      ),
    );
  const bytes = new Uint8Array(await file.arrayBuffer());
  let parsed: ReturnType<typeof parseCsvStructure>;
  try {
    parsed = parseCsvStructure({ name: file.name, type: file.type, bytes });
  } catch {
    parsed = { errors: ["O arquivo não é texto UTF-8 válido"], rows: [] };
  }
  const db = getPrisma(),
    now = new Date();
  const prior = await db.csvImport.findFirst({
    where: { fileHash: hashCsv(bytes) },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
  const venues = await db.venue.findMany({
    select: { id: true, slug: true, status: true },
  });
  const tags = await db.tag.findMany({
    where: { active: true },
    select: { id: true, slug: true },
  });
  const importRecord = await db.$transaction(async (tx) => {
    const created = await tx.csvImport.create({
      data: {
        uploadedById: admin.id,
        originalFileName: file.name,
        originalContent: bytes,
        fileHash: hashCsv(bytes),
        status: parsed.errors.length ? "FAILED" : "VALIDATED",
        ...(parsed.errors.length ? { generalErrors: json(parsed.errors) } : {}),
        fileExpiresAt: addDays(now, 30),
      },
    });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: "CSV_UPLOAD",
      entityType: "CsvImport",
      entityId: created.id,
      metadata: {
        fileName: file.name,
        size: bytes.length,
        hash: created.fileHash,
        previousImportId: prior?.id,
      },
    });
    if (parsed.errors.length) {
      await writeAudit(tx, {
        actorUserId: admin.id,
        action: "CSV_STRUCTURAL_FAILURE",
        entityType: "CsvImport",
        entityId: created.id,
        metadata: { errors: parsed.errors },
      });
      return created;
    }
    const seen = new Map<string, string>();
    let valid = 0,
      invalid = 0,
      duplicates = 0,
      selected = 0;
    for (const row of parsed.rows) {
      const checked = validateCsvRow(row.payload, venues, tags);
      let duplicateEventId: string | undefined,
        duplicateDraftId: string | undefined,
        status: "VALID" | "INVALID" | "POSSIBLE_DUPLICATE" = checked.errors
          .length
          ? "INVALID"
          : "VALID";
      if (checked.normalized) {
        const key = checked.normalized.deduplicationKey;
        const [event, draft] = await Promise.all([
          tx.event.findFirst({
            where: { deduplicationKey: key },
            select: { id: true },
          }),
          tx.importedEventDraft.findFirst({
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
        if (event || draft || seen.has(key)) {
          status = "POSSIBLE_DUPLICATE";
          checked.warnings.push(
            seen.has(key)
              ? "Duplicata dentro deste CSV"
              : "Possível duplicata existente",
          );
        }
        seen.set(key, String(row.rowNumber));
      }
      if (status === "INVALID") invalid++;
      else if (status === "POSSIBLE_DUPLICATE") duplicates++;
      else {
        valid++;
        selected++;
      }
      await tx.csvImportRow.create({
        data: {
          csvImportId: created.id,
          rowNumber: row.rowNumber,
          rawPayload: json(row.payload),
          rawPayloadExpiresAt: addDays(now, 90),
          ...(checked.normalized
            ? { normalizedPayload: json(checked.normalized) }
            : {}),
          status,
          validationErrors: json(checked.errors),
          validationWarnings: json(checked.warnings),
          ...(checked.normalized
            ? { deduplicationKey: checked.normalized.deduplicationKey }
            : {}),
          ...(duplicateEventId ? { duplicateEventId } : {}),
          ...(duplicateDraftId ? { duplicateDraftId } : {}),
          selected: status === "VALID",
        },
      });
    }
    const updated = await tx.csvImport.update({
      where: { id: created.id },
      data: {
        status: "READY",
        totalRows: parsed.rows.length,
        validRows: valid,
        invalidRows: invalid,
        duplicateRows: duplicates,
        selectedRows: selected,
        validatedAt: now,
      },
    });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: "CSV_VALIDATED",
      entityType: "CsvImport",
      entityId: created.id,
      after: { totalRows: parsed.rows.length, valid, invalid, duplicates },
    });
    return updated;
  });
  redirect(
    withMessage(
      detail(importRecord.id),
      prior ? "warning" : "success",
      prior
        ? `Arquivo já enviado anteriormente (${prior.id})`
        : "Arquivo validado",
    ),
  );
}

export async function updateCsvSelection(id: string, formData: FormData) {
  const admin = await requireAdmin(),
    db = getPrisma();
  const current = await db.csvImport.findUnique({ where: { id } });
  if (!current || current.status !== "READY")
    throw new Error("Importação não permite alteração");
  const selected = formData.getAll("selected").map(String);
  await db.$transaction(async (tx) => {
    await tx.csvImportRow.updateMany({
      where: {
        csvImportId: id,
        status: { in: ["VALID", "POSSIBLE_DUPLICATE"] },
      },
      data: { selected: false },
    });
    if (selected.length)
      await tx.csvImportRow.updateMany({
        where: {
          csvImportId: id,
          id: { in: selected },
          status: { in: ["VALID", "POSSIBLE_DUPLICATE"] },
        },
        data: { selected: true },
      });
    const count = await tx.csvImportRow.count({
      where: {
        csvImportId: id,
        selected: true,
        status: { in: ["VALID", "POSSIBLE_DUPLICATE"] },
      },
    });
    await tx.csvImport.update({ where: { id }, data: { selectedRows: count } });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: "CSV_SELECTION_UPDATE",
      entityType: "CsvImport",
      entityId: id,
      metadata: { selectedRows: count },
    });
  });
  revalidatePath(detail(id));
}

export async function ignoreCsvRow(id: string) {
  const admin = await requireAdmin(),
    db = getPrisma();
  const row = await db.csvImportRow.findUnique({ where: { id } });
  if (!row) throw new Error("Linha não encontrada");
  await db.$transaction(async (tx) => {
    await tx.csvImportRow.update({
      where: { id },
      data: { status: "IGNORED", selected: false },
    });
    const selectedRows = await tx.csvImportRow.count({
      where: {
        csvImportId: row.csvImportId,
        selected: true,
        status: { in: ["VALID", "POSSIBLE_DUPLICATE"] },
      },
    });
    await tx.csvImport.update({
      where: { id: row.csvImportId },
      data: { selectedRows },
    });
    await writeAudit(tx, {
      actorUserId: admin.id,
      action: "CSV_ROW_IGNORE",
      entityType: "CsvImportRow",
      entityId: id,
      before: row,
    });
  });
  revalidatePath(detail(row.csvImportId));
}

export async function cancelCsvImport(id: string) {
  const admin = await requireAdmin(),
    db = getPrisma();
  const current = await db.csvImport.findUnique({ where: { id } });
  if (
    !current ||
    !["UPLOADED", "VALIDATED", "READY", "FAILED"].includes(current.status)
  )
    throw new Error("Importação não pode ser cancelada");
  const after = await db.csvImport.update({
    where: { id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  await writeAudit(db, {
    actorUserId: admin.id,
    action: "CSV_CANCEL",
    entityType: "CsvImport",
    entityId: id,
    before: current,
    after,
  });
  redirect(withMessage(detail(id), "success", "Importação cancelada"));
}

export async function confirmCsvImport(id: string) {
  const admin = await requireAdmin(),
    db = getPrisma();
  try {
    await db.$transaction(
      async (tx) => {
        const claimed = await tx.csvImport.updateMany({
          where: { id, status: "READY" },
          data: { status: "VALIDATED" },
        });
        if (claimed.count === 0) {
          const existing = await tx.csvImport.findUnique({
            where: { id },
            select: { status: true },
          });
          if (existing?.status === "IMPORTED") return;
          throw new Error(
            "Importação não está pronta ou já está sendo processada",
          );
        }
        const current = await tx.csvImport.findUnique({
          where: { id },
          include: {
            rows: { where: { selected: true }, orderBy: { rowNumber: "asc" } },
          },
        });
        if (!current) throw new Error("Importação não encontrada");
        if (!current.rows.length)
          throw new Error("Selecione ao menos uma linha válida");
        if (
          current.rows.some(
            (r) =>
              !["VALID", "POSSIBLE_DUPLICATE"].includes(r.status) ||
              !r.normalizedPayload,
          )
        )
          throw new Error("Há linha inválida selecionada");
        const source = await tx.agendaSource.create({
          data: {
            name: `CSV ${current.originalFileName} · ${new Date().toLocaleDateString("pt-BR")}`,
            type: "CSV",
            status: "ACTIVE",
            defaultConfidence: 0.6,
            createdById: admin.id,
          },
        });
        let created = 0;
        for (const row of current.rows) {
          if (row.importedDraftId) continue;
          const p = row.normalizedPayload as Record<string, unknown>;
          const duplicateEvent = await tx.event.findFirst({
            where: { deduplicationKey: String(p.deduplicationKey) },
            select: { id: true },
          });
          const duplicateDraft = await tx.importedEventDraft.findFirst({
            where: {
              deduplicationKey: String(p.deduplicationKey),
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
          });
          const draft = await tx.importedEventDraft.create({
            data: {
              agendaSourceId: source.id,
              venueId: String(p.venueId),
              submittedById: admin.id,
              title: String(p.title),
              normalizedTitle: String(p.normalizedTitle),
              description: p.description ? String(p.description) : null,
              startAt: new Date(String(p.startAt)),
              endAt: p.endAt ? new Date(String(p.endAt)) : null,
              lastEntryAt: p.lastEntryAt
                ? new Date(String(p.lastEntryAt))
                : null,
              hasOpenBar: Boolean(p.hasOpenBar),
              openBarDescription: p.openBarDescription
                ? String(p.openBarDescription)
                : null,
              openBarStartAt: p.openBarStartAt
                ? new Date(String(p.openBarStartAt))
                : null,
              openBarEndAt: p.openBarEndAt
                ? new Date(String(p.openBarEndAt))
                : null,
              timezone: String(p.timezone),
              priceMin: p.priceMin === null ? null : Number(p.priceMin),
              priceMax: p.priceMax === null ? null : Number(p.priceMax),
              isFree: Boolean(p.isFree),
              externalUrl: p.externalUrl ? String(p.externalUrl) : null,
              sourceUrl: p.sourceUrl ? String(p.sourceUrl) : null,
              confidence: 0.6,
              rawPayload: json(row.rawPayload),
              rawPayloadExpiresAt: row.rawPayloadExpiresAt,
              status:
                duplicateEvent ||
                duplicateDraft ||
                row.status === "POSSIBLE_DUPLICATE"
                  ? "POSSIBLE_DUPLICATE"
                  : "PENDING_REVIEW",
              deduplicationKey: String(p.deduplicationKey),
              duplicateEventId: duplicateEvent?.id ?? row.duplicateEventId,
              validationIssues: json(row.validationWarnings),
              ...(p.tags ? { tagData: json(p.tags) } : {}),
              submittedAt: new Date(),
            },
          });
          await tx.csvImportRow.update({
            where: { id: row.id },
            data: { status: "IMPORTED", importedDraftId: draft.id },
          });
          await tx.draftReviewHistory.create({
            data: {
              draftId: draft.id,
              actorUserId: admin.id,
              action: "CSV_IMPORT",
              toStatus: draft.status,
            },
          });
          await writeAudit(tx, {
            actorUserId: admin.id,
            action: "CSV_DRAFT_CREATE",
            entityType: "ImportedEventDraft",
            entityId: draft.id,
            metadata: { csvImportId: id, rowNumber: row.rowNumber },
          });
          if (row.status === "POSSIBLE_DUPLICATE")
            await writeAudit(tx, {
              actorUserId: admin.id,
              action: "CSV_DUPLICATE_OVERRIDE",
              entityType: "CsvImportRow",
              entityId: row.id,
              metadata: {
                duplicateEventId: row.duplicateEventId,
                duplicateDraftId: row.duplicateDraftId,
              },
            });
          created++;
        }
        await tx.csvImport.update({
          where: { id },
          data: {
            agendaSourceId: source.id,
            status: "IMPORTED",
            draftsCreated: created,
            confirmedAt: new Date(),
          },
        });
        await writeAudit(tx, {
          actorUserId: admin.id,
          action: "CSV_CONFIRM",
          entityType: "CsvImport",
          entityId: id,
          metadata: { draftsCreated: created, sourceId: source.id },
        });
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    await writeAudit(db, {
      actorUserId: admin.id,
      action: "CSV_CONFIRM_FAILURE",
      entityType: "CsvImport",
      entityId: id,
      metadata: {
        message: error instanceof Error ? error.message : "Falha desconhecida",
      },
    });
    throw error;
  }
  revalidatePath("/admin/revisao-eventos");
  redirect(
    withMessage(
      detail(id),
      "success",
      "Importação confirmada; rascunhos enviados à revisão",
    ),
  );
}

export async function editCsvDraft(id: string, formData: FormData) {
  const admin = await requireAdmin();
  const db = getPrisma();
  const draft = await db.importedEventDraft.findUnique({
    where: { id },
    include: { agendaSource: true },
  });
  if (
    !draft ||
    draft.agendaSource.type !== "CSV" ||
    !draft.venueId ||
    !draft.startAt
  )
    throw new Error("Rascunho CSV invÃ¡lido");
  if (!["PENDING_REVIEW", "POSSIBLE_DUPLICATE"].includes(draft.status))
    throw new Error("Rascunho nÃ£o pode ser editado");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (title.length < 2 || title.length > 200 || description.length > 10_000)
    throw new Error("TÃ­tulo ou descriÃ§Ã£o invÃ¡lidos");
  const after = await db.importedEventDraft.update({
    where: { id },
    data: {
      title,
      description: description || null,
      normalizedTitle: normalizeEventTitle(title),
      deduplicationKey: generateDeduplicationKey({
        venueId: draft.venueId,
        title,
        startAt: draft.startAt,
        timezone: draft.timezone,
      }),
    },
  });
  await writeAudit(db, {
    actorUserId: admin.id,
    action: "CSV_DRAFT_ADMIN_EDIT",
    entityType: "ImportedEventDraft",
    entityId: id,
    before: draft,
    after,
  });
  revalidatePath(`/admin/revisao-eventos/${id}`);
}
