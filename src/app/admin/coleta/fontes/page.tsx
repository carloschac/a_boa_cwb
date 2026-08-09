import { AdminTable, Checkbox, Feedback, Field, PageHeader, SelectField, SubmitButton, TextArea } from "@/components/admin/admin-ui";
import { executeSourceCollection, executeSourceDryRun, saveDiscoverySource, saveVenueSourceProfile } from "@/features/discovery/admin-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function DiscoverySourcesPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const message = await searchParams;
  const db = getPrisma();
  const [sources, venues] = await Promise.all([
    db.agendaSource.findMany({ where: { type: { in: ["OFFICIAL_WEBSITE", "TICKETING", "SEARCH_DISCOVERY"] } }, include: { venue: true }, orderBy: { name: "asc" }, take: 100 }),
    db.venue.findMany({ include: { sourceProfile: true }, orderBy: { name: "asc" }, take: 100 }),
  ]);
  return <>
    <PageHeader title="Fontes de coleta" description="Fontes qualificadas e perfis dos estabelecimentos. Busca externa permanece opcional." />
    <Feedback {...message} />
    <form action={saveDiscoverySource} className="mb-8 grid gap-4 rounded-xl border border-neutral-800 p-5 sm:grid-cols-2">
      <Field label="Nome" name="name" required /><Field label="URL pública" name="sourceUrl" type="url" required />
      <SelectField label="Estabelecimento" name="venueId" required><option value="">Selecione</option>{venues.map((v) => <option value={v.id} key={v.id}>{v.name}</option>)}</SelectField>
      <SelectField label="Tipo" name="type" defaultValue="OFFICIAL_WEBSITE"><option value="OFFICIAL_WEBSITE">Site oficial</option><option value="TICKETING">Bilheteria</option></SelectField>
      <SelectField label="Confiança da fonte" name="trustLevel" defaultValue="OFFICIAL_VENUE"><option value="OFFICIAL_VENUE">Oficial do estabelecimento</option><option value="OFFICIAL_ORGANIZER">Organizador oficial</option><option value="AUTHORIZED_TICKETING">Bilheteria autorizada</option><option value="KNOWN_TICKETING">Bilheteria conhecida</option><option value="AGGREGATOR">Agregador</option><option value="SEARCH_RESULT">Resultado de busca</option></SelectField>
      <SelectField label="Status" name="status" defaultValue="ACTIVE"><option value="ACTIVE">Ativa</option><option value="PAUSED">Pausada</option><option value="DISABLED">Desabilitada</option></SelectField>
      <SelectField label="Frequência preparada" name="crawlFrequency" defaultValue="MANUAL"><option value="MANUAL">Manual</option><option value="DAILY">Diária (sem cron)</option><option value="WEEKLY">Semanal (sem cron)</option><option value="MONTHLY">Mensal (sem cron)</option></SelectField>
      <Checkbox label="Permitir auto-publicação quando todas as travas passarem" name="allowAutoPublish" />
      <Checkbox label="Requer navegador como fallback" name="requiresBrowser" />
      <TextArea label="Notas" name="notes" />
      <div className="sm:col-span-2"><SubmitButton label="Cadastrar fonte" /></div>
    </form>
    <AdminTable headers={["Fonte", "Local", "Confiança", "Falhas", "Automação", "Ações"]}>
      {sources.map((source) => <tr key={source.id}><td className="px-4 py-3">{source.name}<div className="max-w-xs truncate text-xs text-neutral-500">{source.sourceUrl}</div></td><td className="px-4 py-3">{source.venue?.name}</td><td className="px-4 py-3">{source.trustLevel}</td><td className="px-4 py-3">{source.consecutiveFailures}</td><td className="px-4 py-3">{source.allowAutoPublish ? "Autorizada" : "Rascunho"}</td><td className="px-4 py-3"><div className="flex gap-2"><form action={executeSourceDryRun}><input type="hidden" name="sourceId" value={source.id} /><button className="text-orange-400" type="submit">Dry-run</button></form><form action={executeSourceCollection}><input type="hidden" name="sourceId" value={source.id} /><button className="text-orange-400" type="submit">Coletar</button></form></div></td></tr>)}
    </AdminTable>
    <h2 className="mt-10 mb-4 text-xl font-semibold">Perfis dos estabelecimentos</h2>
    <div className="grid gap-4 lg:grid-cols-2">{venues.map((venue) => <form action={saveVenueSourceProfile} className="grid gap-3 rounded-xl border border-neutral-800 p-4" key={venue.id}><input type="hidden" name="venueId" value={venue.id} /><strong>{venue.name}</strong><Field label="Domínio oficial" name="officialDomain" defaultValue={venue.sourceProfile?.officialDomain} /><Field label="Página principal" name="homePageUrl" type="url" defaultValue={venue.sourceProfile?.homePageUrl} /><Field label="Página de agenda" name="agendaPageUrl" type="url" defaultValue={venue.sourceProfile?.agendaPageUrl} /><TextArea label="Aliases, um por linha" name="aliases" defaultValue={jsonLines(venue.sourceProfile?.aliases)} /><TextArea label="Domínios permitidos" name="allowedDomains" defaultValue={jsonLines(venue.sourceProfile?.allowedDomains)} /><TextArea label="Termos de busca" name="searchTerms" defaultValue={jsonLines(venue.sourceProfile?.searchTerms)} /><SubmitButton label="Salvar perfil" /></form>)}</div>
  </>;
}
function jsonLines(value: unknown): string { return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").join("\n") : ""; }
