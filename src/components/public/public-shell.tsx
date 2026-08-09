import Link from "next/link";
import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { ActiveNavLink } from "@/components/layout/active-nav-link";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { EmptyState } from "@/components/public/visual-primitives";
import { auth, signOut } from "@/lib/auth/config";

const publicLinks = [
  { href: "/", label: "Início", icon: "Home", exact: true },
  { href: "/explorar", label: "Explorar", icon: "Compass", exact: false },
  { href: "/estabelecimentos", label: "Locais", icon: "MapPin", exact: false },
  { href: "/eventos", label: "Eventos", icon: "CalendarDays", exact: false },
] as const;

export async function PublicShell({ children }: { children: ReactNode }) {
  const session = await auth();
  const account = session?.user
    ? { href: "/inicio", label: "Conta", icon: "UserRound" as const }
    : { href: "/entrar", label: "Entrar", icon: "LogIn" as const };
  const mobileLinks = session?.user
    ? [
        publicLinks[0],
        publicLinks[1],
        { href: "/para-voce", label: "Para você", icon: "Sparkles" as const },
        { href: "/favoritos", label: "Favoritos", icon: "Heart" as const },
        { href: "/grupos", label: "Grupos", icon: "UsersRound" as const },
      ]
    : [...publicLinks, account];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--background)_88%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <Link className="group flex items-center gap-2.5" href="/">
            <span className="grid size-9 place-items-center rounded-xl bg-[var(--accent)] text-sm font-black text-white shadow-sm transition group-hover:-rotate-3 group-hover:scale-105">
              A
            </span>
            <span className="hidden text-base font-black tracking-tight sm:block">
              A Boa <span className="text-[var(--accent)]">CWB</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <nav aria-label="Navegação pública" className="hidden items-center gap-1 md:flex">
              {publicLinks.map(({ href, label, icon, exact }) => (
                <ActiveNavLink exact={exact} href={href} icon={icon} key={href}>
                  {label}
                </ActiveNavLink>
              ))}
              {session?.user && (
                <>
                  <ActiveNavLink href="/para-voce" icon="Sparkles">Para você</ActiveNavLink>
                  <ActiveNavLink href="/grupos" icon="UsersRound">Grupos</ActiveNavLink>
                </>
              )}
              <ActiveNavLink href={account.href} icon={account.icon}>
                {session?.user ? (session.user.name ?? "Conta") : "Entrar"}
              </ActiveNavLink>
              {session?.user && (
                <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
                  <button className="interactive-button flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium" type="submit">
                    <LogOut className="size-4" /> Sair
                  </button>
                </form>
              )}
            </nav>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto min-h-[75vh] max-w-7xl px-4 py-8 pb-28 sm:py-10 md:pb-12">
        {children}
      </main>
      <nav aria-label="Navegação móvel" className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--background)_94%,transparent)] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_35px_-30px_rgba(0,0,0,.7)] backdrop-blur-xl md:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1">
          {mobileLinks.map(({ href, label, icon }) => (
            <li key={href}>
              <ActiveNavLink compact exact={href === "/"} href={href} icon={icon}>
                {label}
              </ActiveNavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

export function PublicEmpty({ children, title = "Nada por aqui ainda" }: { children: ReactNode; title?: string }) {
  return <EmptyState description={children} title={title} />;
}

export function SectionHeading({ title, href, description }: { title: string; href?: string; description?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
        {description && <p className="text-muted mt-1.5 text-sm leading-relaxed">{description}</p>}
      </div>
      {href && (
        <Link className="interactive-button shrink-0 rounded-full px-4 py-2 text-sm font-semibold" href={href}>
          Ver tudo
        </Link>
      )}
    </div>
  );
}
