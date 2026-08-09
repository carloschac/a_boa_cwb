export function formatEventDate(date: Date, timezone = "America/Sao_Paulo") {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(date);
}

export function formatPrice(input: {
  isFree: boolean;
  priceMin: { toNumber(): number } | number | null;
  priceMax?: { toNumber(): number } | number | null;
}) {
  if (input.isFree) return "Grátis";
  const value =
    input.priceMin == null
      ? null
      : typeof input.priceMin === "number"
        ? input.priceMin
        : input.priceMin.toNumber();
  if (value == null) return "Preço não informado";
  return `A partir de ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)}`;
}

export function formatPriceLevel(level: number | null) {
  return level ? "$".repeat(level) : "Faixa não informada";
}
