"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { PublicFilters } from "@/features/catalog/public-filters";

interface FilterOptions {
  neighborhoods: Array<{ name: string; slug: string }>;
  categories: Array<{ name: string; slug: string }>;
  tags: Array<{ name: string; slug: string }>;
  venues: Array<{ name: string; slug: string }>;
}

function activeFilterCount(filters: PublicFilters) {
  return [
    filters.date,
    filters.customDate,
    filters.neighborhood,
    filters.category,
    filters.price,
    filters.free,
    filters.venue,
    filters.tags.length > 0,
  ].filter(Boolean).length;
}

function Fields({
  filters,
  options,
  mode,
  action,
}: {
  filters: PublicFilters;
  options: FilterOptions;
  mode: "events" | "venues" | "all";
  action: string;
}) {
  const control =
    "input-control h-10 w-full rounded-lg px-3 text-sm outline-none";
  return (
    <div className="grid gap-3.5">
      <input type="hidden" name="q" value={filters.q} />
      <input type="hidden" name="sort" value={filters.sort} />
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Data</span>
        <select
          className={control}
          name="date"
          defaultValue={filters.date ?? ""}
        >
          <option value="">Qualquer data</option>
          <option value="today">Hoje</option>
          <option value="tomorrow">Amanhã</option>
          <option value="weekend">Este fim de semana</option>
          <option value="7days">Próximos 7 dias</option>
          <option value="custom">Data personalizada</option>
        </select>
      </label>
      {filters.date === "custom" && (
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Data personalizada</span>
          <input
            className={control}
            type="date"
            name="customDate"
            defaultValue={filters.customDate}
          />
        </label>
      )}
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Bairro</span>
        <select
          className={control}
          name="neighborhood"
          defaultValue={filters.neighborhood ?? ""}
        >
          <option value="">Todos</option>
          {options.neighborhoods.map((i) => (
            <option key={i.slug} value={i.slug}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Categoria</span>
        <select
          className={control}
          name="category"
          defaultValue={filters.category ?? ""}
        >
          <option value="">Todas</option>
          {options.categories.map((i) => (
            <option key={i.slug} value={i.slug}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Faixa de preço</span>
        <select
          className={control}
          name="price"
          defaultValue={filters.price ?? ""}
        >
          <option value="">Qualquer preço</option>
          {mode === "venues" ? (
            <>
              <option value="1">$</option>
              <option value="2">$$</option>
              <option value="3">$$$</option>
              <option value="4">$$$$</option>
            </>
          ) : (
            <>
              <option value="under-25">Até R$ 25</option>
              <option value="25-50">R$ 25 a R$ 50</option>
              <option value="over-50">Acima de R$ 50</option>
            </>
          )}
        </select>
      </label>
      {mode !== "venues" && (
        <>
          <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm">
            <input
              className="size-4 accent-orange-500"
              type="checkbox"
              name="free"
              value="true"
              defaultChecked={filters.free}
            />
            <span>Somente gratuitos</span>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Estabelecimento</span>
            <select
              className={control}
              name="venue"
              defaultValue={filters.venue ?? ""}
            >
              <option value="">Todos</option>
              {options.venues.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Tags</legend>
        <div className="grid max-h-36 gap-1 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-2">
          {options.tags.map((tag) => (
            <label
              className="flex min-h-9 cursor-pointer items-center gap-3 rounded-md px-2 text-sm transition hover:bg-[var(--surface-raised)]"
              key={tag.slug}
            >
              <input
                className="size-4 accent-orange-500"
                type="checkbox"
                name="tags"
                value={tag.slug}
                defaultChecked={filters.tags.includes(tag.slug)}
              />
              {tag.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-2 pt-1">
        <Link
          className="interactive-button min-h-11 rounded-lg px-3 py-2.5 text-center text-sm"
          href={action}
        >
          Limpar
        </Link>
        <button
          className="primary-action min-h-11 rounded-lg px-3 py-2.5 text-sm font-semibold"
          type="submit"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

export function FilterPanel({
  filters,
  options,
  mode = "events",
  action,
}: {
  filters: PublicFilters;
  options: FilterOptions;
  mode?: "events" | "venues" | "all";
  action: string;
}) {
  const [mobileOpen, setMobileOpen] = useState(false),
    [collapsed, setCollapsed] = useState(true),
    count = activeFilterCount(filters);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);
  const form = (
    <form action={action} method="get">
      <Fields action={action} filters={filters} options={options} mode={mode} />
    </form>
  );
  return (
    <div className="md:row-span-2">
      <button
        aria-expanded={mobileOpen}
        className="interactive-button mb-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 font-medium md:hidden"
        onClick={() => setMobileOpen(true)}
        type="button"
      >
        <SlidersHorizontal className="size-4.5" />
        Filtros
        {count > 0 && (
          <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-neutral-950">
            {count}
          </span>
        )}
      </button>
      {mobileOpen && (
        <div
          aria-modal="true"
          className="fixed inset-0 z-[70] md:hidden"
          onKeyDown={(event) => {
            if (event.key === "Escape") setMobileOpen(false);
          }}
          role="dialog"
          aria-label="Filtros"
        >
          <button
            aria-label="Fechar filtros"
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <section className="surface-popover absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-3xl px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="sticky top-0 z-10 mb-4 flex items-center justify-between bg-[var(--surface)] py-2">
              <div>
                <h2 className="text-lg font-bold">Filtros</h2>
                {count > 0 && (
                  <p className="text-muted text-xs">
                    {count} ativo{count === 1 ? "" : "s"}
                  </p>
                )}
              </div>
              <button
                aria-label="Fechar"
                autoFocus
                className="interactive-button flex size-10 items-center justify-center rounded-full"
                onClick={() => setMobileOpen(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            {form}
          </section>
        </div>
      )}
      <aside
        className={`sticky top-20 hidden transition-[width] duration-200 md:block ${collapsed ? "w-14" : "w-64"}`}
      >
        {collapsed ? (
          <button
            aria-label="Abrir filtros"
            className="interactive-button flex min-h-32 w-14 flex-col items-center justify-center gap-3 rounded-2xl"
            onClick={() => setCollapsed(false)}
            type="button"
          >
            <SlidersHorizontal className="size-5" />
            <span className="text-sm font-medium [writing-mode:vertical-rl]">
              Filtros
            </span>
            {count > 0 && (
              <span className="rounded-full bg-orange-500 px-1.5 text-xs font-bold text-neutral-950">
                {count}
              </span>
            )}
            <ChevronRight className="size-4" />
          </button>
        ) : (
          <div className="surface-card rounded-2xl p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <SlidersHorizontal className="size-4.5" />
                Filtros
              </h2>
              <button
                aria-label="Recolher filtros"
                className="interactive-button flex size-9 items-center justify-center rounded-lg"
                onClick={() => setCollapsed(true)}
                type="button"
              >
                <ChevronLeft className="size-4" />
              </button>
            </div>
            {form}
          </div>
        )}
      </aside>
    </div>
  );
}
