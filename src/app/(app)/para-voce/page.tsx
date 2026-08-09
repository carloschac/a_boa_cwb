import Link from "next/link";
import { Sparkles } from "lucide-react";
import { PersonalizedVenueCard } from "@/components/personalization/personalized-venue-card";
import { EmptyState, PageHeader } from "@/components/public/visual-primitives";
import { calculateVenueMatchScore, compareVenueMatches } from "@/features/personalization/recommendation";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function ForYouPage() {
  const user = await requireUser();
  const db = getPrisma();
  const [profile, venues, favorites] = await Promise.all([
    db.userPreferenceProfile.findUnique({ where: { userId: user.id }, include: { categories: true, tags: true, neighborhoods: true } }),
    db.venue.findMany({ where: { status: "PUBLISHED" }, include: { category: true, neighborhood: true, brand: true, tags: { include: { tag: true } } } }),
    db.favoriteVenue.findMany({ where: { userId: user.id }, select: { venueId: true } }),
  ]);
  const preferences = { categoryIds: profile?.categories.map((item) => item.categoryId) ?? [], tagIds: profile?.tags.map((item) => item.tagId) ?? [], neighborhoodIds: profile?.neighborhoods.map((item) => item.neighborhoodId) ?? [], priceLevels: profile?.priceLevels ?? [] };
  const favoriteIds = new Set(favorites.map(({ venueId }) => venueId));
  const ranked = venues.map((venue) => ({ ...venue, match: calculateVenueMatchScore({ id: venue.id, categoryId: venue.categoryId, neighborhoodId: venue.neighborhoodId, priceLevel: venue.priceLevel, tags: venue.tags.map(({ tagId, tag }) => ({ tagId, name: tag.name })) }, preferences) })).sort((a, b) => compareVenueMatches({ id: a.id, name: a.name, score: a.match.score }, { id: b.id, name: b.name, score: b.match.score }));
  return (
    <section>
      <PageHeader eyebrow="Escolhas com a sua cara" title="Para você" description="Compatibilidade calculada a partir das suas preferências — sem mudar os pesos, só deixando os motivos mais claros." actions={<Link className="interactive-button rounded-xl px-4 py-3 font-semibold" href="/preferencias">Editar preferências</Link>} />
      {ranked.length ? <div className="mt-8 grid gap-5 md:grid-cols-2">{ranked.map((venue) => <PersonalizedVenueCard favorite={favoriteIds.has(venue.id)} key={venue.id} reasons={venue.match.reasons} returnTo="/para-voce" score={venue.match.score} venue={venue} />)}</div> : <EmptyState className="mt-8" icon={Sparkles} title="Vamos descobrir o que combina com você" description="Defina algumas preferências para receber uma seleção mais pessoal." action={<Link className="primary-action rounded-xl px-5 py-3 font-semibold" href="/preferencias">Escolher preferências</Link>} />}
    </section>
  );
}
