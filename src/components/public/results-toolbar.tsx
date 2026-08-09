"use client";

import Link from "next/link";
import type { PublicFilters } from "@/features/catalog/public-filters";

export function ResultsToolbar({
  total,
  action,
  filters,
}: {
  total: number;
  action: string;
  filters: PublicFilters;
}) {
  const activeValues = [
    filters.q,
    filters.date,
    filters.neighborhood,
    filters.category,
    filters.price,
    filters.free,
    filters.venue,
    ...filters.tags,
  ].filter(Boolean);
  const active = activeValues.length > 0;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2">
        <p className="text-sm font-bold">{total} resultado{total === 1 ? "" : "s"}</p>
        {active && <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">{activeValues.length} filtro{activeValues.length === 1 ? "" : "s"}</span>}
      </div>
      <div className="flex items-center gap-2">
        {active && (
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted-strong)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--accent)] focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none"
            href={action}
          >
            Limpar filtros
          </Link>
        )}
        <form action={action} method="get">
          {filters.q && <input type="hidden" name="q" value={filters.q} />}{" "}
          {filters.date && (
            <input type="hidden" name="date" value={filters.date} />
          )}{" "}
          {filters.customDate && (
            <input type="hidden" name="customDate" value={filters.customDate} />
          )}{" "}
          {filters.neighborhood && (
            <input
              type="hidden"
              name="neighborhood"
              value={filters.neighborhood}
            />
          )}{" "}
          {filters.category && (
            <input type="hidden" name="category" value={filters.category} />
          )}{" "}
          {filters.price && (
            <input type="hidden" name="price" value={filters.price} />
          )}{" "}
          {filters.free && <input type="hidden" name="free" value="true" />}{" "}
          {filters.venue && (
            <input type="hidden" name="venue" value={filters.venue} />
          )}{" "}
          {filters.tags.map((tag) => (
            <input key={tag} type="hidden" name="tags" value={tag} />
          ))}
          <label className="flex items-center gap-2 text-sm">
            <span className="hidden text-[var(--muted)] sm:inline">
              Ordenar
            </span>
            <select
              aria-label="Ordenar resultados"
              className="input-control h-10 rounded-lg px-3 outline-none"
              name="sort"
              value={filters.sort}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
            >
              <option value="date">Data mais próxima</option>
              <option value="recent">Mais recentes</option>
              <option value="price">Menor preço</option>
              <option value="alpha">Ordem alfabética</option>
            </select>
          </label>
        </form>
      </div>
    </div>
  );
}
