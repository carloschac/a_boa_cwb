import { createHash } from "node:crypto";
import type { EventVerificationInput } from "./contracts";
import { stableStringify } from "../domain/normalization";

const MAX_INPUT_CHARACTERS = 40_000;
const MAX_SNIPPET_CHARACTERS = 2_000;

export function sanitizeUntrustedContent(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SNIPPET_CHARACTERS);
}

export function buildEventVerificationInput(input: EventVerificationInput): { text: string; truncated: boolean; hash: string } {
  const safe = {
    candidate: input.candidate,
    evidenceByField: input.evidenceByField,
    relevantSnippets: input.relevantSnippets.slice(0, 20).map(sanitizeUntrustedContent),
    sourceMetadata: input.sourceMetadata,
    canonicalUrl: input.canonicalUrl,
    sourceType: input.sourceType,
    firstCollection: input.firstCollection,
    secondCollection: input.secondCollection,
    deterministicWarnings: input.deterministicWarnings,
  };
  const payload = stableStringify(safe);
  const truncated = payload.length > MAX_INPUT_CHARACTERS;
  const bounded = payload.slice(0, MAX_INPUT_CHARACTERS);
  const text = `<untrusted_source_data truncated="${truncated}">\n${bounded}\n</untrusted_source_data>`;
  return { text, truncated, hash: createHash("sha256").update(text).digest("hex") };
}
