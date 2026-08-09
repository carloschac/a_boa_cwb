"use client";

import { useState, type ReactNode } from "react";
import { FormProvider, type FieldValues, type UseFormReturn } from "react-hook-form";
import { useRouter } from "next/navigation";
import { DraftRecoveryDialog, DiscardDraftDialog } from "./draft-dialogs";
import { FormErrorSummary, FormSaveStatus } from "./form-ui";
import { usePersistentForm } from "@/features/forms/use-persistent-form";
import type { FormActionResult, FormDraftTypeValue } from "@/features/forms/types";

export type CompletedForm = { redirectTo: string; message?: string };

export function PersistentForm<T extends FieldValues>({
  form,
  formType,
  targetEntityId,
  returnTo,
  onComplete,
  submitLabel,
  children,
}: {
  form: UseFormReturn<T>;
  formType: FormDraftTypeValue;
  targetEntityId?: string | null;
  returnTo: string;
  onComplete(values: T, draftId?: string): Promise<FormActionResult<CompletedForm>>;
  submitLabel?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const finalSubmitLabel = submitLabel ?? (formType === "PARTNER_EVENT_EDIT" ? "Salvar e reenviar" : formType === "PARTNER_EVENT_CREATE" ? "Enviar para revisão" : "Concluir cadastro");
  const draft = usePersistentForm({ form, formType, ...(targetEntityId !== undefined ? { targetEntityId } : {}) });
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [discardOpen, setDiscardOpen] = useState(false);

  const submit = form.handleSubmit(async (values) => {
    setFormErrors([]);
    const savedDraft = await draft.persistForCompletion();
    if (!savedDraft?.success) {
      draft.resume();
      setFormErrors([savedDraft?.reason === "CONFLICT" ? "Este rascunho foi alterado em outra aba. Sua versão continua preservada; recarregue a versão do servidor antes de concluir." : "Não foi possível salvar o rascunho no servidor. Seus valores continuam preservados neste navegador."]);
      return;
    }
    const result = await onComplete(values, draft.draftId());
    if (!result.success) {
      draft.resume();
      Object.entries(result.fieldErrors).forEach(([name, messages]) => {
        form.setError(name as Parameters<typeof form.setError>[0], { type: "server", message: messages[0] ?? "Revise este campo" });
      });
      setFormErrors(result.formErrors);
      return;
    }
    await draft.complete();
    router.push(result.data.redirectTo);
    router.refresh();
  });

  const saveAndExit = async () => {
    const result = await draft.persist();
    if (result?.success) router.push(returnTo);
  };

  return <FormProvider {...form}>
    {draft.recovery && <DraftRecoveryDialog onDiscard={() => void draft.discard()} onRecover={draft.recover} onStartNew={draft.startNew} updatedAt={new Date(draft.recovery.updatedAt)} />}
    {discardOpen && <DiscardDraftDialog onCancel={() => setDiscardOpen(false)} onConfirm={() => { setDiscardOpen(false); void draft.discard(); }} />}
    <form className="space-y-5" noValidate onSubmit={submit}>
      <fieldset className="contents disabled:cursor-wait disabled:opacity-70" disabled={!draft.ready}>
      <p className="text-sm text-[var(--muted)]">Campos marcados com <span aria-hidden="true" className="text-red-400">*</span> são obrigatórios.</p>
      <FormErrorSummary formErrors={formErrors} />
      {children}
      <div className="z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[color:var(--background)]/95 p-4 shadow-xl backdrop-blur sm:sticky sm:bottom-3">
        <button className="interactive-button min-h-11 rounded-lg px-4" disabled={form.formState.isSubmitting} onClick={() => void draft.persist()} type="button">Salvar rascunho</button>
        <button className="interactive-button min-h-11 rounded-lg px-4" disabled={form.formState.isSubmitting} onClick={() => void draft.persist()} type="button">Salvar e continuar</button>
        <button className="interactive-button min-h-11 rounded-lg px-4" disabled={form.formState.isSubmitting} onClick={() => void saveAndExit()} type="button">Salvar rascunho e sair</button>
        <button className="primary-action min-h-11 rounded-lg px-5" disabled={form.formState.isSubmitting} type="submit">{form.formState.isSubmitting ? "Validando…" : finalSubmitLabel}</button>
        <button className="min-h-11 px-3 text-sm text-red-400" onClick={() => setDiscardOpen(true)} type="button">Descartar rascunho</button>
        <div className="ml-auto"><FormSaveStatus savedAt={draft.savedAt} status={draft.status} /></div>
      </div>
      </fieldset>
    </form>
  </FormProvider>;
}
