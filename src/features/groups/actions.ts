"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { requireAdmin } from "@/lib/auth/require-admin";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";
import { writeAudit } from "@/features/audit/audit";
import {
  generateSecretToken,
  groupSessionInputSchema,
  hashParticipantToken,
  sanitizeDisplayName,
  selectUniformWinner,
} from "./domain";
import {
  assertRateLimit,
  serverActionIdentifier,
} from "@/features/security/rate-limit";
import { resolveParticipant, setParticipantCookie } from "./participant";

const checked = (data: FormData, name: string) => data.get(name) === "on";

async function requireHost(sessionId: string) {
  const user = await requireUser();
  const session = await getPrisma().groupSession.findUnique({ where: { id: sessionId } });
  if (!session || session.hostUserId !== user.id) throw new Error("Sessão não encontrada");
  return { user, session };
}

export async function createGroupSession(formData: FormData) {
  const user = await requireUser();
  const parsed = groupSessionInputSchema.parse({
    title: formData.get("title"),
    venueIds: [...new Set(formData.getAll("venueIds").map(String))],
    allowGuestVoting: checked(formData, "allowGuestVoting"),
    allowVeto: checked(formData, "allowVeto"),
    maxVotesPerParticipant: formData.get("maxVotesPerParticipant"),
  });
  const db = getPrisma();
  const venues = await db.venue.findMany({
    where: { id: { in: parsed.venueIds }, status: "PUBLISHED" },
    select: { id: true },
  });
  if (venues.length !== parsed.venueIds.length) throw new Error("Uma ou mais opções estão indisponíveis");
  const created = await db.$transaction(async (tx) => {
    const group = await tx.groupSession.create({
      data: {
        hostUserId: user.id,
        title: parsed.title,
        publicToken: generateSecretToken(),
        allowGuestVoting: parsed.allowGuestVoting,
        allowVeto: parsed.allowVeto,
        maxVotesPerParticipant: parsed.maxVotesPerParticipant,
        options: { create: venues.map(({ id }) => ({ venueId: id })) },
        participants: { create: { userId: user.id, displayName: user.name ?? "Anfitrião", isHost: true } },
      },
    });
    await writeAudit(tx, { actorUserId: user.id, action: "GROUP_CREATE", entityType: "GroupSession", entityId: group.id, after: group });
    return group;
  });
  redirect(`/grupos/${created.id}`);
}

export async function updateGroupSettings(sessionId: string, formData: FormData) {
  const { user, session } = await requireHost(sessionId);
  const title = sanitizeDisplayName(formData.get("title"));
  const maxVotes = Number(formData.get("maxVotesPerParticipant"));
  if (!Number.isInteger(maxVotes) || maxVotes < 1 || maxVotes > 20) throw new Error("Limite de votos inválido");
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const after = await tx.groupSession.update({
      where: { id: sessionId },
      data: { title, maxVotesPerParticipant: maxVotes, allowGuestVoting: checked(formData, "allowGuestVoting"), allowVeto: checked(formData, "allowVeto") },
    });
    await writeAudit(tx, { actorUserId: user.id, action: "GROUP_UPDATE", entityType: "GroupSession", entityId: sessionId, before: session, after });
  });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function addGroupOption(sessionId: string, venueId: string) {
  const { user, session } = await requireHost(sessionId);
  if (session.status !== "OPEN") throw new Error("Sessão encerrada");
  const db = getPrisma();
  const [venue, count] = await Promise.all([
    db.venue.findFirst({ where: { id: venueId, status: "PUBLISHED" } }),
    db.groupOption.count({ where: { sessionId, active: true } }),
  ]);
  if (!venue || count >= 20) throw new Error("Opção indisponível");
  const option = await db.groupOption.upsert({
    where: { sessionId_venueId: { sessionId, venueId } },
    create: { sessionId, venueId },
    update: { active: true, removedAt: null },
  });
  await writeAudit(db, { actorUserId: user.id, action: "GROUP_OPTION_ADD", entityType: "GroupOption", entityId: option.id, after: option });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function removeGroupOption(sessionId: string, optionId: string) {
  const { user, session } = await requireHost(sessionId);
  if (session.status !== "OPEN") throw new Error("Sessão encerrada");
  const db = getPrisma();
  const option = await db.groupOption.findFirst({ where: { id: optionId, sessionId } });
  if (!option) throw new Error("Opção não encontrada");
  const activeOptions = await db.groupOption.count({
    where: { sessionId, active: true },
  });
  if (activeOptions <= 2)
    throw new Error("A sessão deve manter pelo menos duas opções");
  const after = await db.groupOption.update({ where: { id: optionId }, data: { active: false, removedAt: new Date() } });
  await writeAudit(db, { actorUserId: user.id, action: "GROUP_OPTION_REMOVE", entityType: "GroupOption", entityId: optionId, before: option, after });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function joinPublicSession(publicToken: string, formData: FormData) {
  await assertRateLimit(
    "group-join",
    await serverActionIdentifier("join"),
  );
  const name = sanitizeDisplayName(formData.get("displayName"));
  const db = getPrisma();
  const group = await db.groupSession.findUnique({ where: { publicToken } });
  if (!group || group.status !== "OPEN") throw new Error("Sessão não está aberta");
  const signedIn = await auth();
  if (signedIn?.user) {
    await db.groupParticipant.upsert({
      where: { sessionId_userId: { sessionId: group.id, userId: signedIn.user.id } },
      create: { sessionId: group.id, userId: signedIn.user.id, displayName: name, isHost: group.hostUserId === signedIn.user.id },
      update: { displayName: name, lastInteractionAt: new Date() },
    });
  } else {
    const current = await resolveParticipant(group.id);
    if (current) {
      await db.groupParticipant.update({ where: { id: current.id }, data: { displayName: name, lastInteractionAt: new Date() } });
    } else {
      const token = generateSecretToken();
      await db.groupParticipant.create({ data: { sessionId: group.id, displayName: name, guestTokenHash: hashParticipantToken(token) } });
      await setParticipantCookie(group.id, token);
    }
  }
  redirect(`/s/${publicToken}`);
}

async function publicContext(publicToken: string) {
  const db = getPrisma();
  const group = await db.groupSession.findUnique({ where: { publicToken } });
  if (!group || group.status !== "OPEN") throw new Error("Sessão não está aberta");
  const participant = await resolveParticipant(group.id);
  if (!participant) throw new Error("Entre na sessão para continuar");
  await assertRateLimit(
    "group-action",
    await serverActionIdentifier(`participant:${participant.id}`),
  );
  return { db, group, participant };
}

export async function toggleGroupVote(publicToken: string, optionId: string) {
  const { db, group, participant } = await publicContext(publicToken);
  if (!group.allowGuestVoting && !participant.userId) throw new Error("Votação de convidados desabilitada");
  await db.$transaction(async (tx) => {
    const option = await tx.groupOption.findFirst({ where: { id: optionId, sessionId: group.id, active: true, venue: { status: "PUBLISHED" } } });
    if (!option) throw new Error("Opção indisponível");
    const existing = await tx.groupVote.findUnique({ where: { participantId_optionId: { participantId: participant.id, optionId } } });
    if (existing) await tx.groupVote.delete({ where: { id: existing.id } });
    else {
      const total = await tx.groupVote.count({ where: { participantId: participant.id, option: { sessionId: group.id, active: true } } });
      if (total >= group.maxVotesPerParticipant) throw new Error("Limite de votos atingido");
      await tx.groupVote.create({ data: { participantId: participant.id, optionId } });
    }
    await tx.groupParticipant.update({ where: { id: participant.id }, data: { lastInteractionAt: new Date() } });
  });
  revalidatePath(`/s/${publicToken}`);
}

export async function toggleGroupVeto(publicToken: string, optionId: string) {
  const { db, group, participant } = await publicContext(publicToken);
  if (!group.allowVeto) throw new Error("Veto desabilitado");
  if (!group.allowGuestVoting && !participant.userId) throw new Error("Participação de convidados desabilitada");
  const option = await db.groupOption.findFirst({ where: { id: optionId, sessionId: group.id, active: true } });
  if (!option) throw new Error("Opção indisponível");
  const existing = await db.groupVeto.findUnique({ where: { participantId_optionId: { participantId: participant.id, optionId } } });
  if (existing) await db.groupVeto.delete({ where: { id: existing.id } });
  else await db.groupVeto.create({ data: { participantId: participant.id, optionId } });
  revalidatePath(`/s/${publicToken}`);
}

export async function spinRoulette(sessionId: string) {
  const { user, session } = await requireHost(sessionId);
  if (session.status !== "OPEN") throw new Error("Sessão encerrada");
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const participant = await tx.groupParticipant.findUniqueOrThrow({ where: { sessionId_userId: { sessionId, userId: user.id } } });
    const options = await tx.groupOption.findMany({
      where: {
        sessionId,
        active: true,
        venue: { status: "PUBLISHED" },
        ...(session.allowVeto ? { vetoes: { none: {} } } : {}),
      },
      orderBy: { id: "asc" },
    });
    const winner = selectUniformWinner(options);
    const spin = await tx.rouletteSpin.create({
      data: { sessionId, executedById: participant.id, winningOptionId: winner.id, eligibleOptionIds: options.map(({ id }) => id) },
    });
    await writeAudit(tx, { actorUserId: user.id, action: "ROULETTE_SPIN", entityType: "RouletteSpin", entityId: spin.id, after: spin });
  });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function acceptRouletteResult(sessionId: string, spinId: string) {
  const { user, session } = await requireHost(sessionId);
  const db = getPrisma();
  const spin = await db.rouletteSpin.findFirst({ where: { id: spinId, sessionId } });
  if (!spin || session.status !== "OPEN") throw new Error("Resultado inválido");
  await db.$transaction(async (tx) => {
    const after = await tx.groupSession.update({ where: { id: sessionId }, data: { selectedOptionId: spin.winningOptionId, status: "CLOSED", closedAt: new Date() } });
    await writeAudit(tx, { actorUserId: user.id, action: "GROUP_RESULT_ACCEPT", entityType: "GroupSession", entityId: sessionId, before: session, after });
  });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function setGroupStatus(sessionId: string, status: "CLOSED" | "ARCHIVED") {
  const { user, session } = await requireHost(sessionId);
  const db = getPrisma();
  const after = await db.groupSession.update({ where: { id: sessionId }, data: { status, closedAt: status === "CLOSED" ? new Date() : session.closedAt } });
  await writeAudit(db, { actorUserId: user.id, action: status === "CLOSED" ? "GROUP_CLOSE" : "GROUP_ARCHIVE", entityType: "GroupSession", entityId: sessionId, before: session, after });
  revalidatePath(`/grupos/${sessionId}`);
}

export async function adminSetGroupStatus(sessionId: string, status: "CLOSED" | "ARCHIVED") {
  const admin = await requireAdmin();
  const db = getPrisma();
  const before = await db.groupSession.findUniqueOrThrow({ where: { id: sessionId } });
  const after = await db.groupSession.update({ where: { id: sessionId }, data: { status, closedAt: status === "CLOSED" ? new Date() : before.closedAt } });
  await writeAudit(db, { actorUserId: admin.id, action: "ADMIN_GROUP_MODERATE", entityType: "GroupSession", entityId: sessionId, before, after });
  revalidatePath("/admin/grupos");
}
