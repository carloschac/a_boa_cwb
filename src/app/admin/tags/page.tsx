import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { TagForm } from "@/components/admin/basic-forms";
import { saveTag, setBasicActive } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function TagsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const items = await getPrisma().tag.findMany({
    orderBy: { name: "asc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Tags"
        description="Caracteristicas de ambiente, musica e contexto."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <TagForm action={saveTag.bind(null, null)} />
      </section>
      {items.length === 0 ? (
        <EmptyState>Nenhuma tag cadastrada.</EmptyState>
      ) : (
        <AdminTable headers={["Nome", "Grupo", "Slug", "Estado", "Acoes"]}>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="px-4 py-3">{item.name}</td>
              <td className="px-4 py-3">{item.category}</td>
              <td className="px-4 py-3">{item.slug}</td>
              <td className="px-4 py-3">{item.active ? "Ativa" : "Inativa"}</td>
              <td className="px-4 py-3">
                <div className="flex gap-3">
                  <EditLink href={`/admin/tags/${item.id}`} />
                  <form
                    action={setBasicActive.bind(
                      null,
                      "tags",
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
