"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { useFormContext } from "react-hook-form";
import { cn } from "@/lib/utils/cn";

export function RequiredFieldLabel({ children }: { children: ReactNode }) {
  return <>{children} <span aria-hidden="true" className="text-red-400">*</span><span className="sr-only"> (obrigatório)</span></>;
}

export function OptionalFieldLabel({ children }: { children: ReactNode }) {
  return <>{children} <span className="font-normal text-[var(--muted)]">(opcional)</span></>;
}

export function FieldDescription({ id, children }: { id: string; children: ReactNode }) {
  return <p className="text-xs text-[var(--muted)]" id={id}>{children}</p>;
}

export function FieldError({ id, message }: { id: string; message?: string | undefined }) {
  if (!message) return null;
  return <p className="text-sm text-red-400" id={id}>{message}</p>;
}

type BaseFieldProps = {
  name: string;
  label: string;
  required?: boolean;
  description?: string;
  className?: string;
};

export function FormField({ name, label, required, description, className, ...props }: BaseFieldProps & React.InputHTMLAttributes<HTMLInputElement>) {
  const { register, formState: { errors } } = useFormContext();
  const message = errors[name]?.message?.toString();
  const descriptionId = description ? `${name}-description` : undefined;
  const errorId = message ? `${name}-error` : undefined;
  return <label className={cn("grid gap-2 text-sm font-medium", className)} htmlFor={name}>
    <span>{required ? <RequiredFieldLabel>{label}</RequiredFieldLabel> : <OptionalFieldLabel>{label}</OptionalFieldLabel>}</span>
    <input {...register(name)} {...props} aria-describedby={[descriptionId, errorId].filter(Boolean).join(" ") || undefined} aria-invalid={Boolean(message)} aria-required={required} className="h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--foreground)] outline-none transition focus-visible:ring-2 focus-visible:ring-orange-400" id={name} />
    {description && <FieldDescription id={descriptionId!}>{description}</FieldDescription>}
    <FieldError id={errorId ?? `${name}-error`} message={message} />
  </label>;
}

export function FormTextArea({ name, label, required, description, className }: BaseFieldProps) {
  const { register, formState: { errors } } = useFormContext();
  const message = errors[name]?.message?.toString();
  const descriptionId = description ? `${name}-description` : undefined;
  const errorId = message ? `${name}-error` : undefined;
  return <label className={cn("grid gap-2 text-sm font-medium", className)} htmlFor={name}>
    <span>{required ? <RequiredFieldLabel>{label}</RequiredFieldLabel> : <OptionalFieldLabel>{label}</OptionalFieldLabel>}</span>
    <textarea {...register(name)} aria-describedby={[descriptionId, errorId].filter(Boolean).join(" ") || undefined} aria-invalid={Boolean(message)} aria-required={required} className="min-h-28 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 outline-none transition focus-visible:ring-2 focus-visible:ring-orange-400" id={name} />
    {description && <FieldDescription id={descriptionId!}>{description}</FieldDescription>}
    <FieldError id={errorId ?? `${name}-error`} message={message} />
  </label>;
}

export function FormSelect({ name, label, required, children, className, description }: BaseFieldProps & { children: ReactNode }) {
  const { register, formState: { errors } } = useFormContext();
  const message = errors[name]?.message?.toString();
  const errorId = message ? `${name}-error` : undefined;
  return <label className={cn("grid gap-2 text-sm font-medium", className)} htmlFor={name}>
    <span>{required ? <RequiredFieldLabel>{label}</RequiredFieldLabel> : <OptionalFieldLabel>{label}</OptionalFieldLabel>}</span>
    <select {...register(name)} aria-describedby={errorId} aria-invalid={Boolean(message)} aria-required={required} className="h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 outline-none focus-visible:ring-2 focus-visible:ring-orange-400" id={name}>{children}</select>
    {description && <FieldDescription id={`${name}-description`}>{description}</FieldDescription>}
    <FieldError id={errorId ?? `${name}-error`} message={message} />
  </label>;
}

export function FormCheckbox({ name, label, description }: { name: string; label: string; description?: string }) {
  const { register } = useFormContext();
  return <label className="flex min-h-11 items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm" htmlFor={name}>
    <input {...register(name)} className="mt-0.5 size-4 accent-orange-500" id={name} type="checkbox" />
    <span><span className="font-medium">{label}</span>{description && <span className="mt-1 block text-xs text-[var(--muted)]">{description}</span>}</span>
  </label>;
}

export function FormSection({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return <section aria-labelledby={`${id}-title`} className="scroll-mt-24 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5" id={id}>
    <h2 className="text-lg font-bold" id={`${id}-title`}>{title}</h2>
    {description && <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>}
    <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
  </section>;
}

export function FormSectionNavigation({ sections }: { sections: Array<{ id: string; label: string }> }) {
  return <nav aria-label="Seções do formulário" className="flex gap-2 overflow-x-auto pb-2">{sections.map((section) => <a className="interactive-button whitespace-nowrap rounded-full px-3 py-2 text-sm" href={`#${section.id}`} key={section.id}>{section.label}</a>)}</nav>;
}

export function FormErrorSummary({ formErrors = [] }: { formErrors?: string[] }) {
  const { formState: { errors } } = useFormContext();
  const ref = useRef<HTMLDivElement>(null);
  const entries = Object.entries(errors).map(([name, error]) => ({ name, message: error?.message?.toString() ?? "Revise este campo" }));
  const visible = entries.length > 0 || formErrors.length > 0;
  useEffect(() => { if (visible) ref.current?.focus(); }, [visible]);
  if (!visible) return null;
  return <div className="rounded-xl border border-red-700 bg-red-950/40 p-4 text-red-100" ref={ref} role="alert" tabIndex={-1}>
    <p className="font-semibold">Revise os campos antes de concluir:</p>
    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{formErrors.map((message) => <li key={message}>{message}</li>)}{entries.map(({ name, message }) => <li key={name}><button className="underline" onClick={() => document.getElementById(name)?.focus()} type="button">{message}</button></li>)}</ul>
  </div>;
}

export function FormSaveStatus({ status, savedAt }: { status: "idle" | "dirty" | "saving" | "saved" | "local" | "conflict"; savedAt?: Date | null }) {
  const labels = { idle: "", dirty: "Alterações não salvas", saving: "Salvando…", saved: savedAt ? `Salvo às ${savedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Rascunho salvo", local: "Não foi possível salvar. As alterações continuam neste navegador.", conflict: "Conflito detectado. Sua cópia foi preservada neste navegador." };
  return <p aria-live="polite" className="text-sm text-[var(--muted)]">{labels[status]}</p>;
}
