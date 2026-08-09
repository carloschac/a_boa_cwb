import {
  EVENT_TEMPORAL_STATUS_LABELS,
  getEventTemporalStatus,
  type EventTemporalStatus,
} from "@/features/events/event-temporal-status";

const statusClasses: Record<EventTemporalStatus, string> = {
  SCHEDULED: "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  STARTING_SOON:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  OPEN: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  LAST_ENTRY_SOON:
    "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  ENTRY_CLOSED:
    "border-neutral-500/40 bg-neutral-500/10 text-neutral-700 dark:text-neutral-300",
  ENDED:
    "border-neutral-500/40 bg-neutral-500/10 text-neutral-700 dark:text-neutral-300",
  CANCELLED: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
};

type TemporalEvent = Parameters<typeof getEventTemporalStatus>[0];

export function EventStatusBadges({
  event,
  now,
}: {
  event: TemporalEvent & { hasOpenBar?: boolean };
  now?: Date;
}) {
  const effectiveNow =
    now ??
    (process.env.E2E_TEST_NOW
      ? new Date(process.env.E2E_TEST_NOW)
      : new Date());
  const status = getEventTemporalStatus(event, effectiveNow);
  return (
    <div className="flex flex-wrap gap-2">
      <span
        className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClasses[status]}`}
      >
        {EVENT_TEMPORAL_STATUS_LABELS[status]}
      </span>
      {event.hasOpenBar && (
        <span className="rounded-full border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-1 text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300">
          Open bar
        </span>
      )}
    </div>
  );
}
