import assert from "node:assert/strict";
import test from "node:test";
import {
  adjustPrice,
  calculateFairPrice,
} from "../src/lib/pricing/calculatePrice";

test("calculateFairPrice divides the route fuel cost among driver and passengers", () => {
  assert.equal(calculateFairPrice(120, 15, 1.8, 3), 3.6);
});

test("calculateFairPrice returns zero when an input is unavailable", () => {
  assert.equal(calculateFairPrice(0, 15, 1.8, 3), 0);
});

test("adjustPrice applies a percentage increase without allowing a negative price", () => {
  assert.equal(adjustPrice(10, 40), 14);
  assert.equal(adjustPrice(10, -150), 0);
});
