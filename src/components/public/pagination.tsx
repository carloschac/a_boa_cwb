import Link from "next/link";
import { buildPageHref } from "@/features/catalog/public-filters";

export function Pagination({
  page,
  pageCount,
  total,
  params,
}: {
  page: number;
  pageCount: number;
  total: number;
  params: URLSearchParams;
}) {
  if (pageCount <= 1)
    return (
      <p className="text-muted mt-6 text-sm">
        {total} resultado{total === 1 ? "" : "s"}
      </p>
    );
  return (
    <nav
      aria-label="Paginação"
      className="mt-8 flex items-center justify-between gap-4"
    >
      <Link
        aria-disabled={page <= 1}
        className="interactive-button min-h-11 rounded-lg px-4 py-2.5 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-40"
        href={buildPageHref(params, Math.max(1, page - 1))}
      >
        Anterior
      </Link>
      <p className="text-muted text-center text-sm">
        Página {page} de {pageCount} · {total} resultados
      </p>
      <Link
        aria-disabled={page >= pageCount}
        className="interactive-button min-h-11 rounded-lg px-4 py-2.5 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-40"
        href={buildPageHref(params, Math.min(pageCount, page + 1))}
      >
        Próxima
      </Link>
    </nav>
  );
}
