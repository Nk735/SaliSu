import assert from "node:assert/strict";
import test from "node:test";
import { groupTrips } from "../src/lib/groupTrips";
import type { TripGroupingFields } from "../src/types/models";

function trip(
  id: string,
  departureAt: string,
  overrides: Partial<TripGroupingFields> = {},
): TripGroupingFields {
  return {
    id,
    driver_id: "driver-1",
    origin_zone: "Bari",
    destination: "Bari Centro",
    direction: "outbound",
    departure_at: departureAt,
    return_departure_at: null,
    is_recurring: false,
    recurrence_days: null,
    recurrence_until: null,
    recurrence_group_id: null,
    ...overrides,
  };
}

test("groupTrips groups only trips sharing a recurrence group", () => {
  const recurring = { is_recurring: true, recurrence_group_id: "series-1" };
  const groups = groupTrips([
    trip("trip-1", "2026-01-05T08:00:00.000Z", recurring),
    trip("trip-2", "2026-01-06T08:00:00.000Z", recurring),
    trip("trip-3", "2026-01-07T08:00:00.000Z"),
  ]);

  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups
      .find((group) => group.id === "trip-1")
      ?.groupedTrips.map(({ id }) => id),
    ["trip-1", "trip-2"],
  );
  assert.equal(
    groups.find((group) => group.id === "trip-3")?.groupedTrips.length,
    1,
  );
});

test("groupTrips ranks groups with selected weekdays first", () => {
  const groups = groupTrips(
    [
      trip("monday", "2026-01-05T08:00:00.000Z"),
      trip("tuesday", "2026-01-06T08:00:00.000Z"),
    ],
    [new Date("2026-01-06T08:00:00.000Z").getDay()],
  );

  assert.equal(groups[0].id, "tuesday");
});
