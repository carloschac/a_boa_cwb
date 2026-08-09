import Link from "next/link";
import type { ReactNode } from "react";
const colors: Record<string, string> = {
  PENDING: "bg-amber-950 text-amber-200",
  PENDING_REVIEW: "bg-amber-950 text-amber-200",
  NEEDS_CORRECTION: "bg-blue-950 text-blue-200",
  APPROVED: "bg-emerald-950 text-emerald-200",
  PUBLISHED: "bg-emerald-950 text-emerald-200",
  REJECTED: "bg-red-950 text-red-200",
  SUSPENDED: "bg-amber-950 text-amber-200",
  REVOKED: "bg-red-950 text-red-200",
  CANCELLED: "bg-neutral-800 text-neutral-300",
  ACTIVE: "bg-emerald-950 text-emerald-200",
};
export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${colors[status] ?? "bg-neutral-800 text-neutral-300"}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
export function PartnerNav() {
  return (
    <nav className="mb-8 flex flex-wrap gap-2 border-b border-neutral-800 pb-3">
      <Link
        className="rounded-lg px-3 py-2 hover:bg-neutral-900"
        href="/parceiro"
      >
        Painel
      </Link>
      <Link
        className="rounded-lg px-3 py-2 hover:bg-neutral-900"
        href="/parceiro/reivindicar"
      >
        Reivindicar local
      </Link>
      <Link
        className="rounded-lg px-3 py-2 hover:bg-neutral-900"
        href="/parceiro/reivindicacoes"
      >
        Reivindicações
      </Link>
      <Link
        className="rounded-lg px-3 py-2 hover:bg-neutral-900"
        href="/parceiro/rascunhos"
      >
        Rascunhos
      </Link>
    </nav>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
      {children}
    </div>
  );
}
