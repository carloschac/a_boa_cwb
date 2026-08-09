import Link from "next/link";
import { ActiveNavLink } from "./active-nav-link";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const items = [
  { href: "/inicio", label: "Início", icon: "Home" },
  { href: "/para-voce", label: "Para você", icon: "Sparkles" },
  { href: "/favoritos", label: "Favoritos", icon: "Heart" },
  { href: "/grupos", label: "Grupos", icon: "UsersRound" },
] as const;

export function MobileNavigation() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--background)_90%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link className="flex items-center gap-2 font-black tracking-tight" href="/">
            <span className="grid size-9 place-items-center rounded-xl bg-[var(--accent)] text-sm text-white">A</span>
            <span>A Boa <span className="text-[var(--accent)]">CWB</span></span>
          </Link>
          <nav aria-label="Área pessoal" className="hidden items-center gap-1 md:flex">
            {items.map(({ href, label, icon }) => (
              <ActiveNavLink href={href} icon={icon} key={href}>{label}</ActiveNavLink>
            ))}
            <ActiveNavLink href="/preferencias" icon="Settings2">Preferências</ActiveNavLink>
            <ActiveNavLink href="/explorar" icon="Compass">Explorar</ActiveNavLink>
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--background)_94%,transparent)] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_35px_-30px_rgba(0,0,0,.7)] backdrop-blur-xl md:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-4 gap-1">
          {items.map(({ href, label, icon }) => (
            <li key={href}><ActiveNavLink compact href={href} icon={icon}>{label}</ActiveNavLink></li>
          ))}
        </ul>
      </nav>
    </>
  );
}
