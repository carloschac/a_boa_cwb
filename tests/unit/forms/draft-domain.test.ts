import { afterEach, describe, expect, it, vi } from "vitest";
import { createAutosaveScheduler, chooseRecoveryDraft, parseLocalDraft } from "@/features/forms/draft-recovery";
import { draftExpiry, formDraftInputSchema, localDraftKey } from "@/features/forms/draft-domain";

describe("rascunhos recuperáveis", () => {
  afterEach(() => vi.useRealTimers());
  it("isola a chave por usuário, formulário e entidade", () => {
    expect(localDraftKey("user-a", "VENUE_EDIT", "venue-1")).not.toBe(localDraftKey("user-b", "VENUE_EDIT", "venue-1"));
  });
  it("rejeita update sem versão e calcula expiração", () => {
    expect(formDraftInputSchema.safeParse({ draftId: "d", formType: "VENUE_EDIT", payload: {} }).success).toBe(false);
    expect(draftExpiry(new Date("2026-01-01T00:00:00Z")).toISOString()).toBe("2026-01-31T00:00:00.000Z");
  });
  it("recupera a cópia mais recente e ignora fallback corrompido", () => {
    expect(parseLocalDraft("{broken")).toBeNull();
    const local = parseLocalDraft(JSON.stringify({ payload: { name: "local" }, updatedAt: "2026-01-02T00:00:00Z" }));
    const selected = chooseRecoveryDraft({ id: "server", payload: { name: "server" }, version: 2, updatedAt: "2026-01-01T00:00:00Z", expiresAt: "2026-02-01T00:00:00Z" }, local);
    expect(selected?.source).toBe("local");
    expect(selected?.payload).toEqual({ name: "local" });
  });
  it("debounce consolida alterações e flush salva imediatamente", () => {
    vi.useFakeTimers(); const save = vi.fn(); const scheduler = createAutosaveScheduler(save, 1500);
    scheduler.schedule(); scheduler.schedule(); vi.advanceTimersByTime(1499); expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(save).toHaveBeenCalledTimes(1);
    scheduler.schedule(); scheduler.flush(); expect(save).toHaveBeenCalledTimes(2);
  });
});
