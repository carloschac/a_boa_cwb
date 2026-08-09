import Link from "next/link";
import {
  Feedback,
  PageHeader,
  SubmitButton,
} from "@/components/admin/admin-ui";
import { uploadCsv } from "@/features/csv-import/actions";
export const dynamic = "force-dynamic";

export default async function NewImportPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const p = await searchParams;
  return (
    <>
      <PageHeader
        title="Nova importação CSV"
        description="O arquivo será validado no servidor e nunca publicará eventos diretamente."
      />
      <Feedback error={p.error} />
      <section className="mb-6 rounded-xl border border-neutral-800 p-5 text-sm text-neutral-300">
        <h2 className="mb-2 font-semibold text-white">Instruções</h2>
        <p>
          UTF-8, vírgula, até 2 MB e 1.000 linhas. Datas YYYY-MM-DD, horários
          HH:mm, preços com ponto, booleanos true/false e tags separadas por |.
        </p>
        <p className="mt-2">
          São aceitos somente estabelecimentos publicados. Tags desconhecidas
          são ignoradas com aviso.
        </p>
        <Link
          className="mt-4 inline-flex text-orange-400 underline"
          href="/admin/importacoes/template"
        >
          Baixar template oficial
        </Link>
      </section>
      <form
        action={uploadCsv}
        className="grid gap-4 rounded-xl border border-neutral-800 p-5"
      >
        <label className="grid gap-2 font-medium">
          Arquivo CSV
          <input
            className="rounded border border-neutral-700 bg-neutral-950 p-3 focus:ring-2 focus:ring-orange-400"
            name="file"
            type="file"
            accept=".csv,text/csv"
            required
          />
        </label>
        <SubmitButton label="Enviar e validar" />
      </form>
    </>
  );
}
