import Link from "next/link";
import { PageHeader } from "@/components/admin/admin-ui";

const modules = [
  ["cidades", "Cidades"],
  ["bairros", "Bairros"],
  ["categorias", "Categorias"],
  ["tags", "Tags"],
  ["estabelecimentos", "Estabelecimentos"],
  ["fontes", "Fontes"],
  ["eventos", "Eventos"],
  ["coleta", "Descoberta e coleta"],
] as const;

export default function AdminPage() {
  return (
    <>
      <PageHeader
        title="Administracao"
        description="Catalogo e agendas da plataforma."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map(([path, label]) => (
          <Link
            className="rounded-xl border border-neutral-800 bg-neutral-900 p-5 font-medium hover:border-orange-500"
            href={`/admin/${path}`}
            key={path}
          >
            {label}
          </Link>
        ))}
      </div>
    </>
  );
}
