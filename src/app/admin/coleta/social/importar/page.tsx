import { Field, PageHeader, SelectField, SubmitButton, TextArea } from "@/components/admin/admin-ui";
import { SocialCarouselUpload } from "@/components/admin/social-carousel-upload";
import { SocialAnalysisModeSelector } from "@/components/admin/social-analysis-mode-selector";
import { uploadSocialCarousel } from "@/features/discovery/social/admin-actions";
import { getPrisma } from "@/lib/db/prisma";
export const dynamic = "force-dynamic";
export default async function ImportSocialCarouselPage() {
  const venues = await getPrisma().venue.findMany({ orderBy: { name: "asc" }, take: 500 });
  return <><PageHeader title="Importar carrossel social" description="Forneça manualmente as artes autorizadas. O sistema não acessa o Instagram nem solicita credenciais." /><div className="mb-6 rounded-xl border border-amber-700/60 bg-amber-950/40 p-4 text-sm text-amber-100" role="note">Use somente conteúdos que você esteja autorizado a analisar e cadastrar. As imagens serão usadas apenas como evidência e permanecerão pendentes de revisão de direitos antes de qualquer publicação.</div><form action={uploadSocialCarousel} className="grid gap-4 rounded-xl border border-neutral-800 p-5 sm:grid-cols-2"><Field label="URL pública do post" name="postUrl" type="url" required placeholder="https://www.instagram.com/p/..." /><Field label="Perfil oficial" name="profileHandle" required placeholder="@perfil" /><Field label="Data exata da publicação (se conhecida)" name="publishedAt" type="date" /><SelectField label="Estabelecimento existente (opcional)" name="venueId"><option value="">Não associado / novo estabelecimento</option>{venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}</SelectField><TextArea label="Legenda" name="caption" /><SocialAnalysisModeSelector /><SocialCarouselUpload /><div className="sm:col-span-2"><SubmitButton label="Enviar para revisão" /></div></form></>;
}
