import Link from "next/link";

const links = [
  ["/admin/cidades", "Cidades"],
  ["/admin/bairros", "Bairros"],
  ["/admin/categorias", "Categorias"],
  ["/admin/tags", "Tags"],
  ["/admin/marcas", "Marcas"],
  ["/admin/estabelecimentos", "Estabelecimentos"],
  ["/admin/fontes", "Fontes"],
  ["/admin/eventos", "Eventos"],
  ["/admin/reivindicacoes", "Reivindicações"],
  ["/admin/revisao-eventos", "Revisão de eventos"],
  ["/admin/importacoes", "Importações CSV"],
  ["/admin/coleta", "Coleta"],
  ["/admin/coleta/social", "Carrosséis sociais"],
  ["/admin/grupos", "Grupos"],
  ["/admin/usuarios", "Usuários"],
  ["/admin/seguranca", "Segurança"],
] as const;

export function AdminNav() {
  return (
    <div className="mb-8 border-b border-neutral-800 pb-3">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-neutral-400">
          Administração
        </span>
        <Link
          className="inline-flex min-h-10 items-center rounded-lg border border-neutral-700 px-3 py-2 text-sm font-medium text-neutral-200 transition hover:border-orange-500/60 hover:bg-neutral-900 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none"
          href="/"
        >
          Voltar à página inicial
        </Link>
      </div>
      <nav aria-label="Administração" className="overflow-x-auto">
        <ul className="flex min-w-max gap-2">
          {links.map(([href, label]) => (
            <li key={href}>
              <Link
                className="inline-flex rounded-md px-3 py-2 text-sm text-neutral-300 hover:bg-neutral-900 hover:text-white"
                href={href}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
