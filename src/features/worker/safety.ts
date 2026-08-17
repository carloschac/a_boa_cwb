import type { PrismaClient } from "@/generated/prisma/client";
import { databaseNameFromUrl } from "@/lib/db/test-database-mode";

type Environment = Record<string, string | undefined>;

export function resolveWorkerDatabase(environment: Environment) {
  const production = environment.NODE_ENV === "production";
  if (!production) {
    const databaseUrl = environment.TEST_DATABASE_URL?.trim();
    if (!databaseUrl) throw new Error("WORKER_TEST_DATABASE_REQUIRED: TEST_DATABASE_URL não configurada");
    const databaseName = databaseNameFromUrl(databaseUrl, "TEST_DATABASE_URL");
    if (databaseName !== "testdb") throw new Error(`WORKER_TEST_DATABASE_REQUIRED: esperado testdb, recebido ${databaseName}`);
    return { databaseUrl, databaseName, production: false as const };
  }

  if (environment.WORKER_PRODUCTION_ENABLED !== "true") {
    throw new Error("WORKER_PRODUCTION_DISABLED: habilitação explícita obrigatória");
  }
  const databaseUrl = environment.DATABASE_URL?.trim();
  const expected = environment.WORKER_PRODUCTION_DATABASE_NAME?.trim();
  if (!databaseUrl || !expected) throw new Error("WORKER_PRODUCTION_DATABASE_REQUIRED");
  const databaseName = databaseNameFromUrl(databaseUrl);
  if (databaseName !== expected || expected !== "neondb") throw new Error("WORKER_PRODUCTION_DATABASE_MISMATCH");
  return { databaseUrl, databaseName, production: true as const };
}

export async function assertWorkerPublicationSafety(client: PrismaClient, environment: Environment) {
  if (environment.WORKER_ALLOW_ANTHROPIC?.trim().toLowerCase() === "true") {
    throw new Error("WORKER_ANTHROPIC_BLOCKED: o worker recorrente não habilita IA automaticamente");
  }
  const settings = await client.discoverySettings.findUnique({ where: { id: "global" }, select: { publicationMode: true } });
  if ((settings?.publicationMode ?? "ALL_AS_DRAFT") !== "ALL_AS_DRAFT") {
    throw new Error("WORKER_PUBLICATION_POLICY_BLOCKED: exige ALL_AS_DRAFT");
  }
}
