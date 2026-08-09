export const STARTING_SOON_MINUTES = 60;
export const LAST_ENTRY_SOON_MINUTES = 30;

export type EventTemporalStatus =
  | "SCHEDULED"
  | "STARTING_SOON"
  | "OPEN"
  | "LAST_ENTRY_SOON"
  | "ENTRY_CLOSED"
  | "ENDED"
  | "CANCELLED";

export const EVENT_TEMPORAL_STATUS_LABELS: Record<
  EventTemporalStatus,
  string
> = {
  SCHEDULED: "Programado",
  STARTING_SOON: "Começa em breve",
  OPEN: "Aberto agora",
  LAST_ENTRY_SOON: "Últimas entradas",
  ENTRY_CLOSED: "Entrada encerrada",
  ENDED: "Encerrado",
  CANCELLED: "Cancelado",
};

export function getEventTemporalStatus(
  event: {
    status: string;
    startAt: Date;
    lastEntryAt?: Date | null;
    endAt?: Date | null;
    timezone: string;
  },
  now = new Date(),
): EventTemporalStatus {
  if (event.status === "CANCELLED") return "CANCELLED";
  const current = now.getTime();
  const start = event.startAt.getTime();
  const end = event.endAt?.getTime();
  const lastEntry = event.lastEntryAt?.getTime();

  if (current < start) {
    const threshold = start - STARTING_SOON_MINUTES * 60_000;
    return current >= threshold ? "STARTING_SOON" : "SCHEDULED";
  }
  if (end !== undefined && current >= end) return "ENDED";
  if (lastEntry !== undefined) {
    if (current >= lastEntry) return "ENTRY_CLOSED";
    const threshold = lastEntry - LAST_ENTRY_SOON_MINUTES * 60_000;
    if (current >= threshold) return "LAST_ENTRY_SOON";
  }
  return "OPEN";
}
