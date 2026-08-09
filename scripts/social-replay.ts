import { readFile } from "node:fs/promises";
import path from "node:path";
import { replaySocialProviderResponse } from "../src/features/discovery/social/replay";

async function main() {
  const args = process.argv.slice(2);
  const fileIndex = args.indexOf("--provider-response");
  const responseFile = fileIndex >= 0 ? args[fileIndex + 1] : null;
  if (!responseFile) throw new Error("Informe --provider-response <arquivo-json>");
  const publishedAtIndex = args.indexOf("--published-at");
  const timezoneIndex = args.indexOf("--timezone");
  const raw: unknown = JSON.parse(await readFile(path.resolve(responseFile), "utf8"));
  console.log("MODE=LOCAL_PROVIDER_RESPONSE_REPLAY");
  console.log("EXTERNAL_CALLS=0");
  console.log("DATABASE_ACCESS=false");
  console.log("PERSIST=false");
  const replay = replaySocialProviderResponse(raw, {
    publishedAt: publishedAtIndex >= 0 ? args[publishedAtIndex + 1] ?? null : null,
    timezone: timezoneIndex >= 0 ? args[timezoneIndex + 1] : "America/Sao_Paulo",
  });
  console.log("LOCAL_REPLAY_REPORT=" + JSON.stringify(replay, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha no replay local");
  process.exit(1);
});
