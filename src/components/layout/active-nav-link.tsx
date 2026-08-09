"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, Heart, Home, LogIn, MapPin, Settings2, Sparkles, UserRound, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function ActiveNavLink({
  href,
  children,
  icon,
  compact = false,
  exact = false,
  className,
}: {
  href: string;
  children: ReactNode;
  icon?: keyof typeof icons;
  compact?: boolean;
  exact?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const Icon = icon ? icons[icon] : undefined;
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        compact
          ? "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium"
          : "inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium",
        "transition duration-150 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none",
        active
          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
          : "text-[var(--muted-strong)] hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]",
        className,
      )}
      href={href}
    >
      {Icon && <Icon aria-hidden className={compact ? "size-5" : "size-4"} />}
      {children}
    </Link>
  );
}

const icons = { CalendarDays, Compass, Heart, Home, LogIn, MapPin, Settings2, Sparkles, UserRound, UsersRound };
