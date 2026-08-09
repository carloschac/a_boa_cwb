import type { DraftSnapshot } from "./types";

export type LocalDraftEnvelope = {
  payload: Record<string, unknown>;
  draftId?: string | undefined;
  version?: number | undefined;
  updatedAt: string;
};

export function parseLocalDraft(value: string | null): LocalDraftEnvelope | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<LocalDraftEnvelope>;
    if (!parsed.payload || typeof parsed.payload !== "object" || Array.isArray(parsed.payload) || !parsed.updatedAt || Number.isNaN(Date.parse(parsed.updatedAt))) return null;
    return parsed as LocalDraftEnvelope;
  } catch { return null; }
}

export function chooseRecoveryDraft(server: DraftSnapshot | null, local: LocalDraftEnvelope | null) {
  const localSnapshot = local ? { id: local.draftId ?? "local", payload: local.payload, version: local.version ?? 1, updatedAt: local.updatedAt, expiresAt: local.updatedAt, source: "local" as const } : null;
  const serverSnapshot = server ? { ...server, source: "server" as const } : null;
  if (!serverSnapshot) return localSnapshot;
  if (!localSnapshot) return serverSnapshot;
  return new Date(localSnapshot.updatedAt) > new Date(serverSnapshot.updatedAt) ? localSnapshot : serverSnapshot;
}

export function createAutosaveScheduler(callback: () => void, delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    schedule() { clearTimeout(timer); timer = setTimeout(callback, delay); },
    flush() { clearTimeout(timer); callback(); },
    cancel() { clearTimeout(timer); },
  };
}
