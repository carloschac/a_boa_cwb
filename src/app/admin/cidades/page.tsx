import {
  AdminTable,
  EditLink,
  EmptyState,
  Feedback,
  PageHeader,
} from "@/components/admin/admin-ui";
import { CityForm } from "@/components/admin/basic-forms";
import { saveCity, setBasicActive } from "@/features/admin/catalog-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function CitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const message = await searchParams;
  const cities = await getPrisma().city.findMany({
    orderBy: { name: "asc" },
    take: 100,
  });
  return (
    <>
      <PageHeader
        title="Cidades"
        description="Cadastro de cidades suportadas."
      />
      <Feedback {...message} />
      <section className="mb-8">
        <CityForm action={saveCity.bind(null, null)} />
      </section>
      {cities.length === 0 ? (
        <EmptyState>Nenhuma cidade cadastrada.</EmptyState>
      ) : (
        <AdminTable headers={["Nome", "UF", "Timezone", "Estado", "Acoes"]}>
          {cities.map((city) => (
            <tr key={city.id}>
              <td className="px-4 py-3">{city.name}</td>
              <td className="px-4 py-3">{city.stateCode}</td>
              <td className="px-4 py-3">{city.timezone}</td>
              <td className="px-4 py-3">{city.active ? "Ativa" : "Inativa"}</td>
              <td className="px-4 py-3">
                <div className="flex gap-3">
                  <EditLink href={`/admin/cidades/${city.id}`} />
                  <form
                    action={setBasicActive.bind(
                      null,
                      "cidades",
                      city.id,
                      !city.active,
                    )}
                  >
                    <button
                      className="text-neutral-300 hover:text-white"
                      type="submit"
                    >
                      {city.active ? "Desativar" : "Ativar"}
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
