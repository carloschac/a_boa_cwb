import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { adminSetGroupStatus } from "@/features/groups/actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function AdminGroupsPage() {
  const groups = await getPrisma().groupSession.findMany({
    include: {
      host: { select: { name: true, email: true } },
      _count: { select: { participants: true, options: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <PageHeader title="Sessões em grupo" description="Moderação operacional sem alteração de votos ou resultados." />
      {groups.length ? (
        <AdminTable headers={["Sessão", "Anfitrião", "Status", "Participantes", "Ações"]}>
          {groups.map((group) => (
            <tr key={group.id}>
              <td className="px-4 py-3">{group.title}</td>
              <td className="px-4 py-3">{group.host.name ?? group.host.email}</td>
              <td className="px-4 py-3">{group.status}</td>
              <td className="px-4 py-3">{group._count.participants}</td>
              <td className="px-4 py-3"><div className="flex gap-3">{group.status === "OPEN" && <form action={adminSetGroupStatus.bind(null, group.id, "CLOSED")}><button className="text-amber-400">Fechar</button></form>}{group.status !== "ARCHIVED" && <form action={adminSetGroupStatus.bind(null, group.id, "ARCHIVED")}><button className="text-red-400">Arquivar</button></form>}</div></td>
            </tr>
          ))}
        </AdminTable>
      ) : <EmptyState>Nenhuma sessão criada.</EmptyState>}
    </>
  );
}
