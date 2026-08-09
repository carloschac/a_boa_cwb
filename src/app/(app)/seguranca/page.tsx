import { revokeMySessions } from "@/features/security/actions";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function SecurityPage() {
  const user = await requireUser();
  const sessions = await getPrisma().session.count({ where: { userId: user.id } });
  return <section className="mx-auto max-w-2xl"><p className="text-sm font-semibold text-orange-400">Conta</p><h1 className="mt-2 text-3xl font-bold">Segurança</h1><div className="surface-card mt-7 rounded-2xl p-5"><h2 className="text-xl font-bold">Sessões ativas</h2><p className="text-muted mt-2">Há {sessions} sessão(ões) válida(s) para sua conta.</p><form action={revokeMySessions} className="mt-5"><button className="rounded-lg bg-red-700 px-5 py-3 font-semibold text-white">Sair de todos os dispositivos</button></form></div></section>;
}
