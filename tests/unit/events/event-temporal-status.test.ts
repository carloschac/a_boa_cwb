import { describe, expect, it } from "vitest";
import { getEventTemporalStatus } from "@/features/events/event-temporal-status";

const event = {
  status: "PUBLISHED",
  startAt: new Date("2026-08-11T00:00:00.000Z"),
  lastEntryAt: new Date("2026-08-11T02:00:00.000Z"),
  endAt: new Date("2026-08-11T04:00:00.000Z"),
  timezone: "America/Sao_Paulo",
};

describe("derived event temporal status", () => {
  it.each([
    ["2026-08-10T22:00:00.000Z", "SCHEDULED"],
    ["2026-08-10T23:00:00.000Z", "STARTING_SOON"],
    ["2026-08-11T00:00:00.000Z", "OPEN"],
    ["2026-08-11T01:30:00.000Z", "LAST_ENTRY_SOON"],
    ["2026-08-11T02:00:00.000Z", "ENTRY_CLOSED"],
    ["2026-08-11T04:00:00.000Z", "ENDED"],
  ])("returns %s as %s", (now, expected) => {
    expect(getEventTemporalStatus(event, new Date(now))).toBe(expected);
  });

  it("prioritizes cancellation", () => {
    expect(
      getEventTemporalStatus(
        { ...event, status: "CANCELLED" },
        new Date("2026-08-11T01:00:00.000Z"),
      ),
    ).toBe("CANCELLED");
  });

  it("keeps an event without end open after its start", () => {
    expect(
      getEventTemporalStatus(
        { ...event, endAt: null, lastEntryAt: null },
        new Date("2026-08-12T00:00:00.000Z"),
      ),
    ).toBe("OPEN");
  });

  it("compares absolute instants for another original timezone", () => {
    expect(
      getEventTemporalStatus(
        { ...event, timezone: "America/New_York" },
        new Date("2026-08-11T00:00:00.000Z"),
      ),
    ).toBe("OPEN");
  });
});
