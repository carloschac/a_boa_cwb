import { Feedback, Field, PageHeader, SelectField, SubmitButton } from "@/components/admin/admin-ui";
import { updateDiscoverySettings } from "@/features/discovery/admin-actions";
import { getPrisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export default async function DiscoverySettingsPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const message = await searchParams;
  const settings = await getPrisma().discoverySettings.findUnique({ where: { id: "global" } });
  const value = settings ?? { publicationMode: "ALL_AS_DRAFT", aiVerificationMode: "MANUAL", minimumSecondCheckDelayMs: 60000, pastWindowDays: 1, futureWindowDays: 180, maxPagesPerRun: 20, maxPagesPerDomain: 5 };
  return <>
    <PageHeader title="Configurações da coleta" description="Política global e limites conservadores do pipeline." />
    <Feedback {...message} />
    <p className="mb-6 rounded-xl border border-amber-700 bg-amber-950 p-4 text-sm text-amber-100">Somente eventos cujos campos obrigatórios foram confirmados por fontes qualificadas, sem conflitos e após uma segunda coleta poderão ser publicados automaticamente.</p>
    <form action={updateDiscoverySettings} className="grid gap-4 rounded-xl border border-neutral-800 p-5 sm:grid-cols-2">
      <SelectField label="Política de publicação" name="publicationMode" defaultValue={value.publicationMode}><option value="ALL_AS_DRAFT">Todos como rascunho</option><option value="AUTO_PUBLISH_FULLY_VERIFIED">Auto-publicar somente 100%</option></SelectField>
      <SelectField label="Modo da IA" name="aiVerificationMode" defaultValue={value.aiVerificationMode}><option value="OFF">Desligada</option><option value="MANUAL">Manual</option><option value="VERIFY_NON_FULLY_VERIFIED">Verificar não 100%</option><option value="REQUIRED_FOR_AUTO_PUBLISH">Obrigatória para auto-publicação</option></SelectField>
      <Field label="Intervalo mínimo da segunda coleta (ms)" name="minimumSecondCheckDelayMs" type="number" min={0} defaultValue={value.minimumSecondCheckDelayMs} />
      <Field label="Dias passados aceitos" name="pastWindowDays" type="number" min={0} max={30} defaultValue={value.pastWindowDays} />
      <Field label="Dias futuros aceitos" name="futureWindowDays" type="number" min={1} max={365} defaultValue={value.futureWindowDays} />
      <Field label="Máximo de páginas por execução" name="maxPagesPerRun" type="number" min={1} max={100} defaultValue={value.maxPagesPerRun} />
      <Field label="Máximo de páginas por domínio" name="maxPagesPerDomain" type="number" min={1} max={20} defaultValue={value.maxPagesPerDomain} />
      <Field label="Confirmação para modo automático" name="confirmation" placeholder="Digite CONFIRMAR somente se necessário" />
      <div className="sm:col-span-2"><SubmitButton label="Salvar configuração" /></div>
    </form>
  </>;
}
