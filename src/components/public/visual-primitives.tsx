import type { ComponentType, ReactNode } from "react";
import {
  Beer,
  Compass,
  MapPin,
  Martini,
  Mic2,
  Music2,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

const placeholderKinds = [
  { terms: ["karaok"], icon: Mic2, tone: "violet" },
  { terms: ["pub"], icon: Beer, tone: "amber" },
  { terms: ["boteco"], icon: Beer, tone: "emerald" },
  { terms: ["bar"], icon: Martini, tone: "orange" },
  { terms: ["música", "musica", "show"], icon: Music2, tone: "rose" },
] as const;

const tones = {
  orange:
    "from-orange-500/25 via-amber-400/10 to-transparent text-orange-700 dark:text-orange-300",
  amber:
    "from-amber-400/25 via-yellow-300/10 to-transparent text-amber-700 dark:text-amber-300",
  emerald:
    "from-emerald-500/20 via-teal-400/10 to-transparent text-emerald-700 dark:text-emerald-300",
  violet:
    "from-violet-500/25 via-fuchsia-400/10 to-transparent text-violet-700 dark:text-violet-300",
  rose: "from-rose-500/20 via-orange-400/10 to-transparent text-rose-700 dark:text-rose-300",
  neutral:
    "from-slate-400/20 via-orange-400/10 to-transparent text-slate-700 dark:text-slate-300",
} as const;

export function VenuePlaceholder({
  name,
  category,
  className,
  compact = false,
}: {
  name: string;
  category?: string | null | undefined;
  className?: string;
  compact?: boolean;
}) {
  const haystack = `${category ?? ""} ${name}`.toLocaleLowerCase("pt-BR");
  const match = placeholderKinds.find(({ terms }) =>
    terms.some((term) => haystack.includes(term)),
  );
  const Icon = match?.icon ?? Sparkles;
  const tone = tones[match?.tone ?? "neutral"];
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div
      aria-hidden="true"
      className={cn(
        "visual-placeholder relative isolate overflow-hidden bg-gradient-to-br",
        tone,
        compact ? "min-h-24" : "min-h-36",
        className,
      )}
    >
      <div className="absolute -top-10 -right-8 size-32 rounded-full border border-current/10" />
      <div className="absolute -right-2 -bottom-16 size-40 rounded-full bg-current/5 blur-2xl" />
      <Icon className="absolute top-4 left-4 size-6 opacity-80" />
      <span className="absolute right-4 bottom-3 text-4xl font-black tracking-[-0.08em] opacity-15">
        {initials}
      </span>
      <span className="absolute bottom-4 left-4 max-w-[70%] truncate text-[10px] font-bold tracking-[0.18em] uppercase opacity-70">
        {category ?? "Curadoria local"}
      </span>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-2 text-3xl leading-tight font-black tracking-tight sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="text-muted mt-2 max-w-xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Compass,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: Icon;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "surface-card relative overflow-hidden rounded-3xl border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <Icon aria-hidden className="size-6" />
      </div>
      <h2 className="mt-5 text-lg font-bold">{title}</h2>
      {description && (
        <div className="text-muted mx-auto mt-2 max-w-md text-sm leading-relaxed">
          {description}
        </div>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function StatPill({
  icon: Icon = MapPin,
  children,
  tone = "neutral",
}: {
  icon?: Icon;
  children: ReactNode;
  tone?: "neutral" | "accent" | "success" | "danger";
}) {
  const toneClass = {
    neutral: "bg-[var(--surface-raised)] text-[var(--muted-strong)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
    success: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    danger: "bg-red-500/12 text-red-700 dark:text-red-300",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold",
        toneClass,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}

export function ScoreRing({ score }: { score: number }) {
  const safeScore = Math.max(0, Math.min(100, score));
  return (
    <div
      aria-label={`${safeScore}% de compatibilidade`}
      className="score-ring grid size-16 shrink-0 place-items-center rounded-full p-1"
      style={{
        background: `conic-gradient(var(--accent) ${safeScore}%, var(--surface-raised) ${safeScore}% 100%)`,
      }}
    >
      <span className="grid size-full place-items-center rounded-full bg-[var(--surface)] text-sm font-black">
        {safeScore}%
      </span>
    </div>
  );
}
