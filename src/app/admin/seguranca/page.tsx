import { AdminTable, EmptyState, PageHeader } from "@/components/admin/admin-ui";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const monitoredActions = [
  "ADMIN_ROLE_CHANGE",
  "ADMIN_SESSION_REVOKE",
  "SELF_SESSION_REVOKE",
  "ADMIN_GROUP_MODERATE",
  "PUBLISH",
  "ARCHIVE",
] as const;

export default async function AdminSecurityPage() {
  const [logs, sessions, admins] = await Promise.all([
    getPrisma().auditLog.findMany({
      where: { action: { in: [...monitoredActions] } },
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    getPrisma().session.count(),
    getPrisma().user.count({ where: { globalRole: "ADMIN" } }),
  ]);
  return <><PageHeader title="Monitoramento de segurança" description={`${admins} administradores · ${sessions} sessões ativas. Rate limits e bloqueios são enviados aos logs estruturados e ao painel Upstash.`} />{logs.length ? <AdminTable headers={["Data", "Ação", "Entidade", "Ator"]}>{logs.map((log) => <tr key={log.id}><td className="px-4 py-3">{log.createdAt.toLocaleString("pt-BR")}</td><td className="px-4 py-3">{log.action}</td><td className="px-4 py-3">{log.entityType} · {log.entityId}</td><td className="px-4 py-3">{log.actor?.name ?? "Sistema"}</td></tr>)}</AdminTable> : <EmptyState>Nenhum evento de segurança auditado.</EmptyState>}</>;
}
