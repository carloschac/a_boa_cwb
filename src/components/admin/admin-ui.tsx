import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function PageHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-neutral-400">{description}</p>
    </header>
  );
}

export function Feedback({
  success,
  error,
  warning,
}: {
  success?: string | undefined;
  error?: string | undefined;
  warning?: string | undefined;
}) {
  const value = error ?? warning ?? success;
  if (!value) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={cn(
        "mb-6 rounded-lg border p-3 text-sm",
        error
          ? "border-red-800 bg-red-950 text-red-200"
          : warning
            ? "border-amber-700 bg-amber-950 text-amber-100"
            : "border-emerald-800 bg-emerald-950 text-emerald-200",
      )}
    >
      {value}
    </p>
  );
}

export function Field({
  label,
  name,
  defaultValue,
  type = "text",
  required,
  min,
  max,
  step,
  placeholder,
}: {
  label: string;
  name: string;
  defaultValue?: string | number | null | undefined;
  type?: string | undefined;
  required?: boolean | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: string | undefined;
  placeholder?: string | undefined;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span>{label}</span>
      <input
        className="h-10 rounded-md border border-neutral-700 bg-neutral-950 px-3 outline-none focus:ring-2 focus:ring-orange-400"
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        required={required}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
      />
    </label>
  );
}

export function TextArea({
  label,
  name,
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string | null | undefined;
  required?: boolean | undefined;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium sm:col-span-2">
      <span>{label}</span>
      <textarea
        className="min-h-24 rounded-md border border-neutral-700 bg-neutral-950 p-3 outline-none focus:ring-2 focus:ring-orange-400"
        name={name}
        defaultValue={defaultValue ?? ""}
        required={required}
      />
    </label>
  );
}

export function SelectField({
  label,
  name,
  defaultValue,
  children,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string | null | undefined;
  children: ReactNode;
  required?: boolean | undefined;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span>{label}</span>
      <select
        className="h-10 rounded-md border border-neutral-700 bg-neutral-950 px-3 outline-none focus:ring-2 focus:ring-orange-400"
        name={name}
        defaultValue={defaultValue ?? ""}
        required={required}
      >
        {children}
      </select>
    </label>
  );
}

export function Checkbox({
  label,
  name,
  defaultChecked = false,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean | undefined;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        className="size-4 accent-orange-500"
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
      />
      {label}
    </label>
  );
}

export function SubmitButton({ label = "Salvar" }: { label?: string }) {
  return (
    <button
      className="rounded-md bg-orange-500 px-4 py-2 font-medium text-neutral-950 hover:bg-orange-400"
      type="submit"
    >
      {label}
    </button>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-700 p-8 text-center text-neutral-400">
      {children}
    </div>
  );
}

export function AdminTable({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-800">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-neutral-900 text-neutral-300">
          <tr>
            {headers.map((header) => (
              <th className="px-4 py-3 font-medium" key={header}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800">{children}</tbody>
      </table>
    </div>
  );
}

export function EditLink({ href }: { href: string }) {
  return (
    <Link className="text-orange-400 hover:text-orange-300" href={href}>
      Editar
    </Link>
  );
}

export function TagWeights({
  tags,
  selected = [],
}: {
  tags: Array<{ id: string; name: string }>;
  selected?: Array<{ tagId: string; weight: number }> | undefined;
}) {
  const map = new Map(selected.map((item) => [item.tagId, item.weight]));
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-2 text-sm font-medium">Tags e pesos (1–100)</legend>
      <div className="grid gap-2 rounded-lg border border-neutral-800 p-3 sm:grid-cols-2">
        {tags.map((tag) => (
          <div className="flex items-center gap-2" key={tag.id}>
            <input
              className="size-4 accent-orange-500"
              name={`tag:${tag.id}`}
              type="checkbox"
              defaultChecked={map.has(tag.id)}
            />
            <span className="flex-1 text-sm">{tag.name}</span>
            <input
              aria-label={`Peso de ${tag.name}`}
              className="h-8 w-20 rounded border border-neutral-700 bg-neutral-950 px-2"
              name={`weight:${tag.id}`}
              type="number"
              min={1}
              max={100}
              defaultValue={map.get(tag.id) ?? 1}
            />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
