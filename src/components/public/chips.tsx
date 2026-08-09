import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function CategoryChip({
  label,
  href,
  active = false,
}: {
  label: string;
  href: string;
  active?: boolean;
}) {
  return (
    <Link
      className={cn(
        "inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none",
        active
          ? "border-orange-400 bg-orange-500 text-neutral-950"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-orange-500 hover:bg-[var(--surface-soft)]",
      )}
      href={href}
    >
      {label}
    </Link>
  );
}

export function TagChip({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-7 items-center rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--muted-strong)]">
      {label}
    </span>
  );
}
