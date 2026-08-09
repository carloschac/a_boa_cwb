import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { changeUserRole, revokeUserSessions } from "@/features/security/actions";
import { adminEmailAllowlist } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const actor = await requireAdmin();
  const users = await getPrisma().user.findMany({
    include: { _count: { select: { sessions: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const allowlist = adminEmailAllowlist();
  return (
    <>
      <PageHeader
        title="Usuários e acessos"
        description="Promoções são limitadas à allowlist e revogam sessões existentes."
      />
      {!allowlist.size && (
        <p className="mb-6 rounded-lg border border-red-700 bg-red-950 p-3 text-red-100" role="alert">
          ADMIN_EMAIL_ALLOWLIST não está configurada. Em produção, nenhum administrador poderá acessar esta área.
        </p>
      )}
      {users.length ? (
        <AdminTable headers={["Usuário", "Papel", "Sessões", "Último acesso", "Ações"]}>
          {users.map((user) => (
            <tr key={user.id}>
              <td className="px-4 py-3"><strong>{user.name ?? "Sem nome"}</strong><br /><span className="text-xs text-neutral-400">{user.email}</span></td>
              <td className="px-4 py-3">{user.globalRole}</td>
              <td className="px-4 py-3">{user._count.sessions}</td>
              <td className="px-4 py-3">{user.lastSeenAt?.toLocaleString("pt-BR") ?? "—"}</td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-3">
                {user.id !== actor.id && user.globalRole === "USER" && user.email && allowlist.has(user.email.toLowerCase()) && <form action={changeUserRole.bind(null, user.id, "ADMIN")}><button className="text-emerald-400">Promover</button></form>}
                {user.id !== actor.id && user.globalRole === "ADMIN" && <form action={changeUserRole.bind(null, user.id, "USER")}><button className="text-amber-400">Rebaixar</button></form>}
                {user.id !== actor.id && <form action={revokeUserSessions.bind(null, user.id)}><button className="text-red-400">Revogar sessões</button></form>}
                {user.id === actor.id && <span className="text-xs text-neutral-400">Sua conta</span>}
              </div></td>
            </tr>
          ))}
        </AdminTable>
      ) : <EmptyState>Nenhum usuário encontrado.</EmptyState>}
    </>
  );
}
