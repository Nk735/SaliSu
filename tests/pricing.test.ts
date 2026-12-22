import assert from "node:assert/strict";
import test from "node:test";
import {
  adjustPrice,
  calculateFairPrice,
} from "../src/lib/pricing/calculatePrice";
import {
  getMunicipalityCoordinates,
  PUGLIA_MUNICIPALITIES,
} from "../src/lib/pugliaMunicipalities";
import { getMunicipalityDistance } from "../src/lib/pricing/distances";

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

test("getMunicipalityDistance returns the local estimate for supported municipalities", async () => {
  assert.equal(await getMunicipalityDistance("Modugno", "Bari Centro"), 9);
});

test("getMunicipalityDistance calculates an offline estimate for local municipalities", async () => {
  assert.equal(await getMunicipalityDistance("Bari", "Bari Centro"), 1);
});

test("all locally selectable municipalities have bundled coordinates", () => {
  for (const municipality of PUGLIA_MUNICIPALITIES) {
    assert.notEqual(getMunicipalityCoordinates(municipality), null, municipality);
  }
});

test("getMunicipalityDistance reports when no local estimate is available", async () => {
  assert.equal(await getMunicipalityDistance("Comune inesistente", "Bari Centro"), null);
});
