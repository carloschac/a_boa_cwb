import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";
import { verifyCandidateWithAi } from "../src/features/discovery/ai/verification-service";

dotenv.config({ path: [".env.local", ".env"], quiet: true });
const candidateId = process.argv.find((arg) => arg.startsWith("--candidate="))?.split("=")[1];
const actorUserId = process.argv.find((arg) => arg.startsWith("--actor="))?.split("=")[1];
if (!candidateId || !actorUserId) throw new Error("Use --candidate=<id> --actor=<id>");
if (!process.argv.includes("--real") || process.env.ALLOW_REAL_ANTHROPIC !== "1") throw new Error("Chamada real exige --real e ALLOW_REAL_ANTHROPIC=1");
const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("TEST_DATABASE_URL é obrigatória");
const database = new URL(connectionString).pathname.slice(1).toLowerCase();
if (database === "neondb" || connectionString === process.env.DATABASE_URL) throw new Error("Verificação real recusada fora do banco isolado");
const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(connectionString) }) });
async function main() {
try {
  const result = await verifyCandidateWithAi({ client, candidateId, actorUserId });
  console.log(JSON.stringify({ cached: result.cached, status: result.run.status, model: result.run.model, effort: result.run.effort, inputTokens: result.run.inputTokens, outputTokens: result.run.outputTokens, durationMs: result.run.durationMs }, null, 2));
} finally {
  await client.$disconnect();
}
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha na verificação");
  process.exitCode = 1;
});
