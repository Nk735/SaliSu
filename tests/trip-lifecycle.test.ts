import assert from "node:assert/strict";
import test from "node:test";
import { isTripCompletionEligible } from "../src/lib/trips/lifecycle";

test("a return trip is not eligible until 24 hours after the return departure", () => {
  const departure = "2026-01-01T10:00:00.000Z";
  const returnDeparture = "2026-01-02T10:00:00.000Z";

  assert.equal(
    isTripCompletionEligible(
      departure,
      returnDeparture,
      Date.parse("2026-01-03T09:59:59.999Z"),
    ),
    false,
  );
  assert.equal(
    isTripCompletionEligible(
      departure,
      returnDeparture,
      Date.parse("2026-01-03T10:00:00.000Z"),
    ),
    true,
  );
});

test("completion eligibility falls back to departure and rejects invalid dates", () => {
  assert.equal(
    isTripCompletionEligible(
      "2026-01-01T10:00:00.000Z",
      null,
      Date.parse("2026-01-02T10:00:00.000Z"),
    ),
    true,
  );
  assert.equal(
    isTripCompletionEligible("invalid-date", null, Date.now()),
    false,
  );
});
