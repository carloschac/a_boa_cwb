import { notFound } from "next/navigation";
import {
  AdminTable,
  EmptyState,
  Field,
  PageHeader,
  SelectField,
  TextArea,
} from "@/components/admin/admin-ui";
import { StatusBadge } from "@/components/partner/partner-ui";
import { addMembership, updateMembership } from "@/features/partner/actions";
import { getPrisma } from "@/lib/db/prisma";

export default async function RepresentativesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const venue = await getPrisma().venue.findUnique({
    where: { id },
    include: {
      memberships: {
        include: { user: true, originClaim: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!venue) notFound();
  return (
    <>
      <PageHeader
        title={`Representantes de ${venue.name}`}
        description="Gerencie vínculos sem exclusão física."
      />
      <form
        action={async (fd) => {
          "use server";
          await addMembership(
            id,
            String(fd.get("email") ?? ""),
            String(fd.get("role")) as "EDITOR" | "MANAGER" | "OWNER",
            String(fd.get("notes") ?? ""),
          );
        }}
        className="mb-8 grid gap-3 rounded-2xl border border-neutral-800 p-5 sm:grid-cols-2"
      >
        <Field
          label="E-mail do usuário existente"
          name="email"
          type="email"
          required
        />
        <SelectField label="Papel" name="role">
          <option>EDITOR</option>
          <option>MANAGER</option>
          <option>OWNER</option>
        </SelectField>
        <TextArea label="Observações" name="notes" />
        <div>
          <button className="rounded bg-orange-500 px-4 py-2 text-neutral-950">
            Adicionar representante
          </button>
        </div>
      </form>
      {venue.memberships.length ? (
        <AdminTable
          headers={["Usuário", "Papel", "Estado", "Origem", "Alterar"]}
        >
          {venue.memberships.map((m) => (
            <tr key={m.id}>
              <td className="px-4 py-3">{m.user.name ?? m.user.email}</td>
              <td className="px-4 py-3">{m.role}</td>
              <td className="px-4 py-3">
                <StatusBadge status={m.status} />
              </td>
              <td className="px-4 py-3">
                {m.originClaim ? "Reivindicação" : "Manual"}
              </td>
              <td className="px-4 py-3">
                <form
                  action={async (fd) => {
                    "use server";
                    await updateMembership(
                      m.id,
                      String(fd.get("status")) as
                        | "ACTIVE"
                        | "SUSPENDED"
                        | "REVOKED",
                      String(fd.get("role")) as "EDITOR" | "MANAGER" | "OWNER",
                      String(fd.get("notes") ?? ""),
                    );
                  }}
                  className="grid gap-2"
                >
                  <SelectField label="Papel" name="role" defaultValue={m.role}>
                    {["EDITOR", "MANAGER", "OWNER"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Estado"
                    name="status"
                    defaultValue={m.status}
                  >
                    {["ACTIVE", "SUSPENDED", "REVOKED"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </SelectField>
                  <TextArea
                    label="Observações"
                    name="notes"
                    defaultValue={m.notes}
                  />
                  <button className="rounded bg-orange-500 px-3 py-2 text-neutral-950">
                    Salvar
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </AdminTable>
      ) : (
        <EmptyState>Nenhum representante.</EmptyState>
      )}
    </>
  );
}
