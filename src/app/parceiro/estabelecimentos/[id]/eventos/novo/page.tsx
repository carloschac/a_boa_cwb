import { Feedback, PageHeader } from "@/components/admin/admin-ui";
import { DraftForm } from "@/components/partner/draft-form";
import { requireVenueMembership } from "@/features/partner/authorization";
import { getPrisma } from "@/lib/db/prisma";
export default async function NewDraftPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, p] = await Promise.all([params, searchParams]);
  await requireVenueMembership(id);
  const tags = await getPrisma().tag.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <PageHeader
        title="Enviar evento"
        description="A submissão será revisada antes da publicação."
      />
      <Feedback error={p.error} />
      <DraftForm venueId={id} tags={tags} />
    </>
  );
}
