import type { ImportedEventInput } from "./imported-event-input";

export interface AdapterSourceDescriptor {
  sourceId: string;
  sourceUrl?: string | undefined;
}

export interface AdapterValidationResult {
  valid: boolean;
  issues: string[];
}

/**
 * Extension point for V1.1 adapters. The launch V1 intentionally ships no
 * concrete adapters or automatic collection.
 */
export interface AgendaSourceAdapter<TInput = unknown> {
  readonly kind: string;
  validateInput(input: TInput): Promise<AdapterValidationResult>;
  normalize(
    input: TInput,
    source: AdapterSourceDescriptor,
  ): Promise<ImportedEventInput[]>;
}
