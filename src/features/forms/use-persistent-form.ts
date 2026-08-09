"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import {
  consumeFormDraft,
  discardFormDraft,
  getFormDraftBootstrap,
  saveFormDraft,
} from "./draft-actions";
import type { DraftSnapshot, FormDraftTypeValue } from "./types";
import { chooseRecoveryDraft, parseLocalDraft, type LocalDraftEnvelope } from "./draft-recovery";

export function usePersistentForm<T extends FieldValues>({
  form,
  formType,
  targetEntityId,
  debounceMs = 1500,
}: {
  form: UseFormReturn<T>;
  formType: FormDraftTypeValue;
  targetEntityId?: string | null | undefined;
  debounceMs?: number;
}) {
  const [status, setStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "local" | "conflict">("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [recovery, setRecovery] = useState<(DraftSnapshot & { source: "server" | "local" }) | null>(null);
  const [ready, setReady] = useState(false);
  const storageKey = useRef<string | null>(null);
  const draftId = useRef<string | undefined>(undefined);
  const version = useRef<number | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestPayload = useRef<Record<string, unknown>>(form.getValues());
  const revision = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const completing = useRef(false);

  const writeLocal = useCallback((payload: Record<string, unknown>) => {
    if (!storageKey.current) return;
    const envelope: LocalDraftEnvelope = { payload, draftId: draftId.current, version: version.current, updatedAt: new Date().toISOString() };
    localStorage.setItem(storageKey.current, JSON.stringify(envelope));
  }, []);

  const persist = useCallback(() => {
    const operation = saveQueue.current.then(async () => {
      const payload = latestPayload.current;
      const savingRevision = revision.current;
      writeLocal(payload);
      setStatus("saving");
      try {
        const result = await saveFormDraft({ draftId: draftId.current, version: version.current, formType, targetEntityId: targetEntityId ?? null, payload });
        if (!result.success) {
          if (result.reason === "CONFLICT" && JSON.stringify(result.serverDraft.payload) === JSON.stringify(payload)) {
            draftId.current = result.serverDraft.id;
            version.current = result.serverDraft.version;
            setSavedAt(new Date(result.serverDraft.updatedAt));
            setStatus("saved");
            writeLocal(payload);
            return { success: true as const, draft: result.serverDraft };
          }
          setStatus(result.reason === "CONFLICT" ? "conflict" : "local");
          return result;
        }
        draftId.current = result.draft.id;
        version.current = result.draft.version;
        setSavedAt(new Date(result.draft.updatedAt));
        if (revision.current === savingRevision) {
          setStatus("saved");
          writeLocal(payload);
        } else {
          setStatus("dirty");
          writeLocal(latestPayload.current);
        }
        return result;
      } catch {
        setStatus("local");
        return null;
      }
    });
    saveQueue.current = operation.then(() => undefined, () => undefined);
    return operation;
  }, [formType, targetEntityId, writeLocal]);

  useEffect(() => {
    let active = true;
    void getFormDraftBootstrap(formType, targetEntityId).then((bootstrap) => {
      if (!active) return;
      storageKey.current = bootstrap.storageKey;
      const stored = localStorage.getItem(bootstrap.storageKey);
      const local = parseLocalDraft(stored);
      if (stored && !local) localStorage.removeItem(bootstrap.storageKey);
      const candidate = chooseRecoveryDraft(bootstrap.draft, local);
      if (candidate) setRecovery(candidate);
      else setReady(true);
    }).catch(() => setReady(true));
    return () => { active = false; };
  }, [formType, targetEntityId]);

  useEffect(() => {
    if (!ready) return;
    const subscription = form.watch((values) => {
      if (completing.current) return;
      latestPayload.current = values as Record<string, unknown>;
      revision.current += 1;
      setStatus("dirty");
      writeLocal(latestPayload.current);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void persist(), debounceMs);
    });
    return () => { subscription.unsubscribe(); clearTimeout(timer.current); };
  }, [debounceMs, form, persist, ready, writeLocal]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (status !== "dirty" && status !== "saving" && status !== "local" && status !== "conflict") return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const recover = useCallback(() => {
    if (!recovery) return;
    form.reset(recovery.payload as T);
    latestPayload.current = recovery.payload;
    if (recovery.id !== "local") draftId.current = recovery.id;
    version.current = recovery.version;
    setRecovery(null);
    setReady(true);
    setStatus("saved");
    setSavedAt(new Date(recovery.updatedAt));
  }, [form, recovery]);

  const startNew = useCallback(() => { setRecovery(null); setReady(true); }, []);
  const discard = useCallback(async () => {
    const id = draftId.current ?? (recovery?.id !== "local" ? recovery?.id : undefined);
    if (id) await discardFormDraft(id);
    if (storageKey.current) localStorage.removeItem(storageKey.current);
    draftId.current = undefined;
    version.current = undefined;
    setRecovery(null);
    form.reset();
    setStatus("idle");
    setReady(true);
  }, [form, recovery]);

  const complete = useCallback(async () => {
    completing.current = true;
    clearTimeout(timer.current);
    await saveQueue.current;
    await consumeFormDraft(draftId.current);
    if (storageKey.current) localStorage.removeItem(storageKey.current);
    setStatus("saved");
  }, []);

  const persistForCompletion = useCallback(async () => {
    completing.current = true;
    clearTimeout(timer.current);
    await saveQueue.current;
    return persist();
  }, [persist]);

  const resume = useCallback(() => {
    completing.current = false;
  }, []);

  return { status, savedAt, recovery, recover, startNew, discard, persist, persistForCompletion, resume, complete, ready, draftId: () => draftId.current };
}
