import {
  RAW_PAYLOAD_RETENTION_DAYS,
  type ImportedEventInput,
} from "../contracts/imported-event-input";
import type { CreateImportedEventDraftInput } from "../domain/imported-event-draft";
import type { ImportedEventDraftRepository } from "../repositories/imported-event-draft-repository";
import { createImportedEventDraftSchema } from "../validation/imported-event-draft-schema";

export function normalizeEventTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasRawPayload(input: ImportedEventInput): boolean {
  return input.rawPayload !== undefined && input.rawPayload !== null;
}

export class CreateImportedEventDraft {
  constructor(
    private readonly repository: ImportedEventDraftRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(input: CreateImportedEventDraftInput) {
    const validInput = createImportedEventDraftSchema.parse(input);
    const rawPayloadExpiresAt = hasRawPayload(validInput)
      ? new Date(
          this.now().getTime() +
            RAW_PAYLOAD_RETENTION_DAYS * 24 * 60 * 60 * 1000,
        )
      : undefined;

    return this.repository.create({
      ...validInput,
      normalizedTitle: normalizeEventTitle(validInput.title),
      ...(rawPayloadExpiresAt ? { rawPayloadExpiresAt } : {}),
    });
  }
}
