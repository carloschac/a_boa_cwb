import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { normalizeDatabaseUrl } from "@/lib/db/connection-string";
import { afterAll, describe, expect, it } from "vitest";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;
let prisma: PrismaClient | undefined;

describeWithDatabase("Neon PostgreSQL integration", () => {
  it("connects to PostgreSQL and executes a query", async () => {
    if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL is required");
    prisma = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: normalizeDatabaseUrl(testDatabaseUrl),
      }),
    });

    const result = await prisma.$queryRaw<
      Array<{ value: number }>
    >`SELECT 1 AS value`;
    expect(result[0]?.value).toBe(1);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });
});
