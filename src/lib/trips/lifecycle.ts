export const TRIP_COMPLETION_GRACE_MS = 24 * 60 * 60 * 1000;

export function isTripCompletionEligible(
  departureAt: string,
  returnDepartureAt: string | null,
  now: number,
): boolean {
  const finalDepartureAt = new Date(returnDepartureAt || departureAt).getTime();
  return (
    Number.isFinite(finalDepartureAt) &&
    finalDepartureAt + TRIP_COMPLETION_GRACE_MS <= now
  );
}
