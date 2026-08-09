import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { CategoryForm } from "@/components/admin/basic-forms";
import { saveCategory, setBasicActive } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const items = await getPrisma().category.findMany({
    orderBy: { name: "asc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Categorias"
        description="Categorias principais dos estabelecimentos."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <CategoryForm action={saveCategory.bind(null, null)} />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhuma categoria cadastrada.</EmptyState>
      ) : (
        <AdminTable headers={["Nome", "Slug", "Estado", "Acoes"]}>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{item.slug}</td>
              <td className="px-4 py-3">{item.active ? "Ativa" : "Inativa"}</td>
              <td className="px-4 py-3">
                <div className="flex gap-3">
                  <EditLink href={`/admin/categorias/${item.id}`} />
                  <form
                    action={setBasicActive.bind(
                      null,
                      "categorias",
                      item.id,
                      !item.active,
                    )}
                  >
                    <button type="submit">
                      {item.active ? "Desativar" : "Ativar"}
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
}
