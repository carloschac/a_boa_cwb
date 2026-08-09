export function isTransientAnthropicError(error: unknown): boolean {
  const status = anthropicErrorStatus(error);
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 529 || (error instanceof Error && /timeout|timed out|abort/i.test(error.message));
}

export function anthropicErrorStatus(error: unknown): number | null {
  return error && typeof error === "object" && "status" in error && typeof (error as { status?: unknown }).status === "number" ? (error as { status: number }).status : null;
}
