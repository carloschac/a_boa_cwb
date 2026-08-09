import dotenv from "dotenv";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { normalizeDatabaseUrl } from "../src/lib/db/connection-string";
import { runDiscoveryPipeline } from "../src/features/discovery/pipeline/discovery-pipeline";

dotenv.config({ path: [".env.local", ".env"], quiet: true });
const args = process.argv.slice(2);
const persist = args.includes("--persist");
const dryRun = !persist || args.includes("--dry-run");
const all = args.includes("--all");
const venue = valueOf("--venue");
const sourceId = valueOf("--source");
const output = valueOf("--output");
if (!all && !venue && !sourceId) throw new Error("Informe --all, --venue=<slug> ou --source=<id>");
const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("TEST_DATABASE_URL é obrigatória");
assertIsolatedDatabase(connectionString);
const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: normalizeDatabaseUrl(connectionString) }) });
async function main() {
try {
  const report = await runDiscoveryPipeline({
    client,
    ...(venue ? { venueSlugs: [venue] } : {}),
    ...(sourceId ? { sourceIds: [sourceId] } : {}),
    dryRun,
    persist,
    secondCheckDelayMs: Number(process.env.DISCOVERY_SECOND_CHECK_DELAY_MS ?? 200),
  });
  const safeReport = JSON.stringify(report, null, 2);
  console.log(safeReport);
  if (output) {
    const target = resolve(output);
    await writeFile(target, safeReport, { encoding: "utf8", flag: "wx" });
    console.log(`Relatório salvo em ${target}`);
  }
} finally {
  await client.$disconnect();
}
}

function valueOf(name: string): string | undefined {
  const inline = args.find((arg) => arg.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}
function assertIsolatedDatabase(value: string) {
  const url = new URL(value);
  const database = url.pathname.replace(/^\//, "");
  if (!database || database.toLowerCase() === "neondb" || value === process.env.DATABASE_URL) throw new Error("Execução recusada: configure um TEST_DATABASE_URL isolado e distinto do banco principal");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha na coleta");
  process.exitCode = 1;
});
