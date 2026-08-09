import type { Prisma } from "@/generated/prisma/client";

export type AuditAction = string;

export function toAuditJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(value, (_key, current) => {
      if (current instanceof Date) return current.toISOString();
      if (typeof current === "bigint") return current.toString();
      if (current && typeof current === "object" && "toNumber" in current) {
        return String(current);
      }
      return current;
    }),
  ) as Prisma.InputJsonValue;
}

export interface AuditWriter {
  auditLog: {
    create(args: {
      data: {
        actorUserId: string;
        action: AuditAction;
        entityType: string;
        entityId: string;
        beforeData?: Prisma.InputJsonValue;
        afterData?: Prisma.InputJsonValue;
        metadata?: Prisma.InputJsonValue;
      };
    }): Promise<unknown>;
  };
}

export function writeAudit(
  client: AuditWriter,
  input: {
    actorUserId: string;
    action: AuditAction;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
    metadata?: unknown;
  },
) {
  return client.auditLog.create({
    data: {
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.before !== undefined
        ? { beforeData: toAuditJson(input.before) }
        : {}),
      ...(input.after !== undefined
        ? { afterData: toAuditJson(input.after) }
        : {}),
      ...(input.metadata !== undefined
        ? { metadata: toAuditJson(input.metadata) }
        : {}),
    },
  });
}
