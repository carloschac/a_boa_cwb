import {
  Feedback,
  Field,
  PageHeader,
  SelectField,
  SubmitButton,
  TextArea,
} from "@/components/admin/admin-ui";
import { createClaim } from "@/features/partner/actions";
import { getPrisma } from "@/lib/db/prisma";
export default async function ClaimCreatePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  const p = await searchParams;
  const venues = await getPrisma().venue.findMany({
    where: {
      status: "PUBLISHED",
      ...(p.q ? { name: { contains: p.q, mode: "insensitive" } } : {}),
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: 50,
  });
  return (
    <>
      <PageHeader
        title="Reivindicar estabelecimento"
        description="Informe seu vínculo e evidências. A administração revisará a solicitação."
      />
      <Feedback error={p.error} />
      <form className="mb-6 flex gap-2">
        <Field label="Pesquisar estabelecimento" name="q" defaultValue={p.q} />
        <SubmitButton label="Pesquisar" />
      </form>
      <form
        action={createClaim}
        className="grid gap-4 rounded-2xl border border-neutral-800 p-5 sm:grid-cols-2"
      >
        <SelectField label="Estabelecimento" name="venueId" required>
          <option value="">Selecione</option>
          {venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Tipo de vínculo" name="relationshipType" required>
          <option value="OWNER">Proprietário</option>
          <option value="MANAGER">Gerente</option>
          <option value="EMPLOYEE">Funcionário</option>
          <option value="AGENCY">Agência</option>
          <option value="OTHER">Outro</option>
        </SelectField>
        <TextArea
          label="Justificativa (mínimo 20 caracteres)"
          name="justification"
        />
        <TextArea
          label="Evidências — um texto ou link HTTPS por linha"
          name="evidence"
        />
        <div className="sm:col-span-2">
          <SubmitButton label="Enviar reivindicação" />
        </div>
      </form>
    </>
  );
}
