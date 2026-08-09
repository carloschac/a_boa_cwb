"use client";
import { useFormStatus } from "react-dom";

export function ImportSubmitButton({ kind }: { kind: "confirm" | "cancel" }) {
  const { pending } = useFormStatus(),
    confirming = kind === "confirm";
  return (
    <button
      className={
        confirming
          ? "rounded bg-emerald-600 px-4 py-2 font-semibold disabled:opacity-60"
          : "rounded bg-red-700 px-4 py-2 disabled:opacity-60"
      }
      disabled={pending}
      onClick={(event) => {
        if (
          !window.confirm(
            confirming
              ? "Criar rascunhos para todas as linhas selecionadas?"
              : "Cancelar esta importação?",
          )
        )
          event.preventDefault();
      }}
    >
      {pending
        ? "Processando…"
        : confirming
          ? "Confirmar importação"
          : "Cancelar importação"}
    </button>
  );
}
