import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

dotenv.config({ path: ".env.local" });
const url = process.env.TEST_DATABASE_URL;
const describeDatabase = url ? describe : describe.skip;
const pool = url ? new pg.Pool({ connectionString: url.replace("sslmode=require", "sslmode=verify-full") }) : null;

describeDatabase("FormDraft no banco de testes", () => {
  const userId = randomUUID();
  const draftId = randomUUID();
  beforeAll(async () => {
    await pool!.query(`insert into "User" (id,email,"globalRole","createdAt","updatedAt") values ($1,$2,'ADMIN',now(),now())`, [userId, `form-draft-${userId}@example.test`]);
  });
  afterAll(async () => {
    await pool!.query(`delete from "User" where id=$1`, [userId]);
    await pool!.end();
  });

  it("persiste e recupera payload incompleto", async () => {
    await pool!.query(`insert into "FormDraft" (id,"userId","formType",payload,"expiresAt","createdAt","updatedAt") values ($1,$2,'VENUE_CREATE',$3,now()+interval '30 days',now(),now())`, [draftId, userId, JSON.stringify({ name: "Nome preservado", neighborhoodId: "" })]);
    const result = await pool!.query<{ payload: { name: string; neighborhoodId: string }; version: number }>(`select payload,version from "FormDraft" where id=$1 and status='ACTIVE'`, [draftId]);
    expect(result.rows[0]?.payload).toEqual({ name: "Nome preservado", neighborhoodId: "" });
    expect(result.rows[0]?.version).toBe(1);
  });

  it("detecta conflito otimista sem sobrescrever a primeira aba", async () => {
    const first = await pool!.query(`update "FormDraft" set payload=$1,version=version+1,"updatedAt"=now() where id=$2 and version=1`, [JSON.stringify({ name: "aba 1" }), draftId]);
    const stale = await pool!.query(`update "FormDraft" set payload=$1,version=version+1,"updatedAt"=now() where id=$2 and version=1`, [JSON.stringify({ name: "aba 2" }), draftId]);
    expect(first.rowCount).toBe(1); expect(stale.rowCount).toBe(0);
    const saved = await pool!.query<{ payload: { name: string } }>(`select payload from "FormDraft" where id=$1`, [draftId]);
    expect(saved.rows[0]?.payload.name).toBe("aba 1");
  });

  it("consome e descarta de forma idempotente", async () => {
    const consumed = await pool!.query(`update "FormDraft" set status='CONSUMED',"consumedAt"=now() where id=$1 and status='ACTIVE'`, [draftId]);
    const again = await pool!.query(`update "FormDraft" set status='CONSUMED',"consumedAt"=now() where id=$1 and status='ACTIVE'`, [draftId]);
    expect(consumed.rowCount).toBe(1); expect(again.rowCount).toBe(0);
  });
});
