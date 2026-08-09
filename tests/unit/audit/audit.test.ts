import { describe, expect, it, vi } from "vitest";
import { writeAudit } from "@/features/audit/audit";

describe("audit log", () => {
  it("writes actor, entity and before/after snapshots", async () => {
    const create = vi.fn().mockResolvedValue({ id: "audit-1" });
    const client = { auditLog: { create } };
    await writeAudit(client, {
      actorUserId: "admin-1",
      action: "UPDATE",
      entityType: "Venue",
      entityId: "venue-1",
      before: { name: "Antes" },
      after: { name: "Depois" },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: "admin-1",
        action: "UPDATE",
        entityType: "Venue",
        entityId: "venue-1",
        beforeData: { name: "Antes" },
        afterData: { name: "Depois" },
      }),
    });
  });
});
