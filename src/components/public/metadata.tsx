import { formatInTimeZone } from "date-fns-tz";
import { formatPrice } from "@/features/catalog/formatters";

export function DateBadge({
  date,
  timezone,
}: {
  date: Date;
  timezone: string;
}) {
  return (
    <time
      className="absolute top-4 left-4 grid min-w-14 rounded-xl bg-neutral-950/90 px-3 py-2 text-center shadow-lg"
      dateTime={date.toISOString()}
    >
      <span className="text-xs font-bold text-orange-400 uppercase">
        {formatInTimeZone(date, timezone, "MMM")}
      </span>
      <span className="text-xl leading-none font-black">
        {formatInTimeZone(date, timezone, "dd")}
      </span>
    </time>
  );
}

export function PriceLabel({
  isFree,
  priceMin,
}: {
  isFree: boolean;
  priceMin: { toNumber(): number } | number | null;
}) {
  return <span>{formatPrice({ isFree, priceMin })}</span>;
}
