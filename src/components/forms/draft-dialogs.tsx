"use client";

import type { ReactNode } from "react";

function DialogFrame({ title, children, actions }: { title: string; children: ReactNode; actions: ReactNode }) {
  return <div aria-labelledby="draft-dialog-title" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog"><div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--background)] p-6 shadow-2xl"><h2 className="text-xl font-bold" id="draft-dialog-title">{title}</h2><div className="mt-3 text-sm text-[var(--muted)]">{children}</div><div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div></div></div>;
}

export function DraftRecoveryDialog({ updatedAt, onRecover, onStartNew, onDiscard }: { updatedAt: Date; onRecover(): void; onStartNew(): void; onDiscard(): void }) {
  return <DialogFrame actions={<><button className="interactive-button rounded-lg px-4 py-2" onClick={onDiscard} type="button">Descartar</button><button className="interactive-button rounded-lg px-4 py-2" onClick={onStartNew} type="button">Começar novo</button><button className="primary-action rounded-lg px-4 py-2" onClick={onRecover} type="button">Continuar rascunho</button></>} title="Você tem um rascunho salvo"><p>Última atualização: {updatedAt.toLocaleString("pt-BR")}. Escolha conscientemente qual versão deseja usar.</p></DialogFrame>;
}

export function DiscardDraftDialog({ onCancel, onConfirm }: { onCancel(): void; onConfirm(): void }) {
  return <DialogFrame actions={<><button className="interactive-button rounded-lg px-4 py-2" onClick={onCancel} type="button">Continuar editando</button><button className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white" onClick={onConfirm} type="button">Descartar definitivamente</button></>} title="Descartar rascunho?"><p>Esta ação remove a cópia recuperável. O cadastro publicado não será alterado.</p></DialogFrame>;
}
