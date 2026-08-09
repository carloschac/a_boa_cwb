import { Heart } from "lucide-react";
import { toggleFavoriteVenue } from "@/features/personalization/actions";

export function FavoriteButton({
  venueId,
  active,
  returnTo,
}: {
  venueId: string;
  active: boolean;
  returnTo: string;
}) {
  return (
    <form action={toggleFavoriteVenue.bind(null, venueId, returnTo)}>
      <button
        aria-label={active ? "Remover dos favoritos" : "Adicionar aos favoritos"}
        className="interactive-button inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
        type="submit"
      >
        <Heart className="size-4" fill={active ? "currentColor" : "none"} />
        {active ? "Favoritado" : "Favoritar"}
      </button>
    </form>
  );
}
