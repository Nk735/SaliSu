import type { TripGroup, TripGroupingFields } from "@/types/models";

export function getTripGroupKey(trip: TripGroupingFields) {
  if (trip.recurrence_group_id) return `series:${trip.recurrence_group_id}`;
  if (!trip.is_recurring) return `trip:${trip.id}`;
  return [
    "legacy-series",
    trip.driver_id,
    trip.origin_zone,
    trip.destination,
    trip.direction,
    trip.departure_at?.slice(11, 16),
    trip.return_departure_at?.slice(11, 16) || "",
    (trip.recurrence_days || []).join(","),
    trip.recurrence_until || "",
  ].join(":");
}

export function groupTrips<T extends TripGroupingFields>(
  trips: T[],
  selectedDays: number[] = [],
): TripGroup<T>[] {
  const groups = new Map<string, TripGroup<T>>();

  trips.forEach((trip) => {
    const key = getTripGroupKey(trip);
    const existing = groups.get(key);
    if (existing) {
      existing.groupedTrips.push(trip);
    } else {
      groups.set(key, { ...trip, groupedTrips: [trip] });
    }
  });

  return [...groups.values()].sort((a, b) => {
    const overlap = (group: TripGroup<T>) =>
      selectedDays.reduce(
        (count, day) =>
          count +
          (group.groupedTrips.some(
            (trip) => new Date(trip.departure_at).getDay() === day,
          )
            ? 1
            : 0),
        0,
      );
    return overlap(b) - overlap(a);
  });
}
