"use client";

import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PersistentForm } from "@/components/forms/persistent-form";
import { FormCheckbox, FormField, FormSection, FormTextArea } from "@/components/forms/form-ui";
import { completeAdminReviewEventForm } from "@/features/forms/completion-actions";
import { partnerEventSubmissionSchema, type PartnerEventFormValues } from "@/features/forms/form-schemas";

type ReviewDraft = {
  venueId: string;
  title: string;
  description: string | null;
  startLocal: string;
  lastEntryLocal: string;
  endLocal: string;
  hasOpenBar: boolean;
  openBarDescription: string | null;
  openBarStartLocal: string;
  openBarEndLocal: string;
  timezone: string;
  priceMin: string | null;
  priceMax: string | null;
  isFree: boolean;
  externalUrl: string | null;
  sourceUrl: string | null;
  partnerNotes: string | null;
};

export function AdminReviewEventForm({ id, draft }: { id: string; draft: ReviewDraft }) {
  const form = useForm<PartnerEventFormValues>({
    resolver: zodResolver(partnerEventSubmissionSchema) as Resolver<PartnerEventFormValues>,
    mode: "onBlur",
    defaultValues: {
      venueId: draft.venueId, title: draft.title, slug: "rascunho", description: draft.description ?? "",
      startLocal: draft.startLocal, lastEntryLocal: draft.lastEntryLocal, endLocal: draft.endLocal,
      timezone: draft.timezone, priceMin: draft.priceMin ?? "", priceMax: draft.priceMax ?? "",
      isFree: draft.isFree, hasOpenBar: draft.hasOpenBar, openBarDescription: draft.openBarDescription ?? "",
      openBarStartLocal: draft.openBarStartLocal, openBarEndLocal: draft.openBarEndLocal,
      externalUrl: draft.externalUrl ?? "", sourceUrl: draft.sourceUrl ?? "", partnerNotes: draft.partnerNotes ?? "",
      status: "DRAFT", primarySourceId: "", tags: {},
    },
  });
  const isFree = useWatch({ control: form.control, name: "isFree" });
  const hasOpenBar = useWatch({ control: form.control, name: "hasOpenBar" });
  return <PersistentForm form={form} formType="EVENT_EDIT" onComplete={(values) => completeAdminReviewEventForm(id, values)} returnTo="/admin/revisao-eventos" submitLabel="Salvar ajustes da revisão" targetEntityId={id}>
    <FormSection id="review-content" title="Conteúdo em revisão"><FormField className="sm:col-span-2" label="Título" name="title" required /><FormTextArea className="sm:col-span-2" label="Descrição" name="description" /></FormSection>
    <FormSection id="review-times" title="Data e horários"><FormField label="Abertura" name="startLocal" required type="datetime-local" /><FormField label="Limite de entrada" name="lastEntryLocal" type="datetime-local" /><FormField label="Encerramento" name="endLocal" type="datetime-local" /><FormField label="Timezone" name="timezone" required /></FormSection>
    <FormSection id="review-entry" title="Entrada e preço"><FormCheckbox label="Evento gratuito" name="isFree" />{!isFree && <><FormField label="Preço mínimo" min={0} name="priceMin" step="0.01" type="number" /><FormField label="Preço máximo" min={0} name="priceMax" step="0.01" type="number" /></>}<FormField label="Link externo" name="externalUrl" type="url" /><FormField label="Link da fonte" name="sourceUrl" type="url" /></FormSection>
    <FormSection id="review-openbar" title="Open bar"><FormCheckbox label="Possui open bar" name="hasOpenBar" />{hasOpenBar && <><FormTextArea className="sm:col-span-2" label="Descrição do open bar" name="openBarDescription" /><FormField label="Início" name="openBarStartLocal" type="datetime-local" /><FormField label="Fim" name="openBarEndLocal" type="datetime-local" /></>}</FormSection>
  </PersistentForm>;
}
