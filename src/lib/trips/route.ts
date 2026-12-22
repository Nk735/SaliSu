type TripRouteInput = {
  origin_zone: string;
  destination: string;
  direction?: string | null;
};

export function getTripRoute({ origin_zone, destination, direction }: TripRouteInput) {
  return direction === "Solo ritorno"
    ? { origin: destination, destination: origin_zone }
    : { origin: origin_zone, destination };
}

export function formatTripRoute(trip: TripRouteInput) {
  const route = getTripRoute(trip);
  return `${route.origin} → ${route.destination}`;
}
