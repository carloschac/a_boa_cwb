import Link from "next/link";
import { Heart } from "lucide-react";
import { PersonalizedVenueCard } from "@/components/personalization/personalized-venue-card";
import { EmptyState, PageHeader } from "@/components/public/visual-primitives";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function FavoritesPage() {
  const user = await requireUser();
  const favorites = await getPrisma().favoriteVenue.findMany({ where: { userId: user.id, venue: { status: "PUBLISHED" } }, include: { venue: { include: { neighborhood: true, category: true, brand: true } } }, orderBy: { createdAt: "desc" } });
  return (
    <section>
      <PageHeader eyebrow="Sua curadoria" title="Favoritos" description="Os lugares que chamaram sua atenção, reunidos para a próxima decisão." actions={<Link className="interactive-button inline-flex min-h-11 items-center rounded-xl px-4 font-semibold" href="/explorar">Encontrar mais lugares</Link>} />
      {favorites.length ? <div className="mt-8 grid gap-5 md:grid-cols-2">{favorites.map(({ venue }) => <PersonalizedVenueCard favorite key={venue.id} returnTo="/favoritos" venue={venue} />)}</div> : <EmptyState className="mt-8" icon={Heart} title="Sua lista está pronta para começar" description="Explore lugares em Curitiba e toque em Favoritar quando encontrar uma boa." action={<Link className="primary-action rounded-xl px-5 py-3 font-semibold" href="/explorar">Explorar lugares</Link>} />}
    </section>
  );
}
