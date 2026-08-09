"use client";

import { Check, Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const choices = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Laptop },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  return (
    <details className="group/theme relative">
      <summary
        aria-label="Alterar tema"
        className="interactive-button flex size-10 cursor-pointer list-none items-center justify-center rounded-full"
      >
        {mounted && theme === "light" ? (
          <Sun className="size-4.5" />
        ) : mounted && theme === "dark" ? (
          <Moon className="size-4.5" />
        ) : (
          <Laptop className="size-4.5" />
        )}
      </summary>
      <div className="surface-popover absolute top-12 right-0 z-50 w-40 rounded-xl p-1.5 shadow-xl">
        {choices.map(({ value, label, icon: Icon }) => (
          <button
            className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-sm transition hover:bg-[var(--surface-raised)] focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none"
            key={value}
            onClick={(event) => {
              setTheme(value);
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
            type="button"
          >
            <Icon className="size-4" />
            <span className="flex-1 text-left">{label}</span>
            {mounted && theme === value && (
              <Check className="size-4 text-orange-500" />
            )}
          </button>
        ))}
      </div>
    </details>
  );
}
