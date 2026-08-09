import { CheckCircle2, SlidersHorizontal, UsersRound } from "lucide-react";
import { PageHeader, VenuePlaceholder } from "@/components/public/visual-primitives";
import { createGroupSession } from "@/features/groups/actions";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function NewGroupPage({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const user = await requireUser();
  const { venue: preselected } = await searchParams;
  const db = getPrisma();
  const [venues, favorites] = await Promise.all([
    db.venue.findMany({ where: { status: "PUBLISHED" }, include: { neighborhood: true, category: true }, orderBy: { name: "asc" } }),
    db.favoriteVenue.findMany({ where: { userId: user.id }, select: { venueId: true } }),
  ]);
  const favoriteIds = new Set(favorites.map(({ venueId }) => venueId));
  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Junte a galera" title="Nova sessão" description="Escolha de 2 a 20 lugares. Depois, você compartilha o link para votar." />
      <form action={createGroupSession} className="mt-8 space-y-8">
        <label className="grid gap-2"><span className="font-semibold">Título</span><input className="input-control h-12 rounded-xl px-4" maxLength={80} name="title" placeholder="Rolê de sexta" required /></label>
        <fieldset>
          <legend className="mb-4 flex items-center gap-2 font-bold"><CheckCircle2 className="size-5 text-[var(--accent)]" /> Estabelecimentos</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {venues.map((venue) => (
              <label className="surface-card interactive-card grid cursor-pointer grid-cols-[5.5rem_1fr] overflow-hidden rounded-2xl has-[:checked]:border-orange-500 has-[:checked]:ring-2 has-[:checked]:ring-orange-500/20" key={venue.id}>
                <VenuePlaceholder compact category={venue.category?.name} className="h-full min-h-24" name={venue.name} />
                <span className="flex items-center gap-3 p-4"><input className="size-5 shrink-0" defaultChecked={preselected === venue.id} name="venueIds" type="checkbox" value={venue.id} /><span><strong className="block leading-tight">{venue.name}</strong><small className="text-muted mt-1 block">{venue.neighborhood.name}{favoriteIds.has(venue.id) ? " · Favorito" : ""}</small></span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="surface-card grid gap-5 rounded-2xl p-5 sm:grid-cols-2">
          <legend className="px-2 font-bold"><span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" /> Como vai funcionar</span></legend>
          <label className="flex min-h-11 items-center gap-3"><input className="size-5" defaultChecked name="allowGuestVoting" type="checkbox" /> Permitir voto de convidados</label>
          <label className="flex min-h-11 items-center gap-3"><input className="size-5" name="allowVeto" type="checkbox" /> Permitir veto</label>
          <label className="grid gap-2 sm:col-span-2"><span>Máximo de votos por pessoa</span><input className="input-control h-11 rounded-lg px-3 sm:max-w-48" defaultValue={3} max={20} min={1} name="maxVotesPerParticipant" type="number" /></label>
        </fieldset>
        <button className="primary-action inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 font-bold sm:w-auto"><UsersRound className="size-5" /> Criar e compartilhar</button>
      </form>
    </section>
  );
}
