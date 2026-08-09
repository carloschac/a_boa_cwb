import Link from "next/link";
import { PageHeader } from "@/components/admin/admin-ui";
import { Card, StatusBadge } from "@/components/partner/partner-ui";
import { requireVenueMembership } from "@/features/partner/authorization";
export default async function PartnerVenuePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { membership } = await requireVenueMembership(id);
  return (
    <>
      <PageHeader
        title={membership.venue.name}
        description="Visão do estabelecimento representado."
      />
      <Card>
        <div className="flex justify-between">
          <p>
            Papel: <strong>{membership.role}</strong>
          </p>
          <StatusBadge status={membership.status} />
        </div>
        <p className="mt-4 text-neutral-400">{membership.venue.addressLine}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-neutral-950"
            href={`/parceiro/estabelecimentos/${id}/eventos/novo`}
          >
            Enviar evento
          </Link>
          <Link
            className="rounded-lg border border-neutral-700 px-4 py-2"
            href={`/parceiro/estabelecimentos/${id}/eventos`}
          >
            Ver agenda e submissões
          </Link>
        </div>
        {["MANAGER", "OWNER"].includes(membership.role) && (
          <p className="mt-6 rounded-lg bg-neutral-950 p-4 text-sm text-neutral-400">
            Para solicitar alterações no perfil, entre em contato com a
            administração.
          </p>
        )}
      </Card>
    </>
  );
}
