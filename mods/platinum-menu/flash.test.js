import { test } from "node:test";
import assert from "node:assert/strict";
import { flashSteps, BLINK_MS } from "./flash.js";

test("three flashes: off then on, three times, ending lit", () => {
  assert.deepEqual(flashSteps(), [false, true, false, true, false, true]);
});

test("the count sets the number of flashes", () => {
  assert.deepEqual(flashSteps(1), [false, true]);
  assert.deepEqual(flashSteps(0), []);
});

test("the whole flash is short enough to feel instant", () => {
  assert.ok(flashSteps().length * BLINK_MS <= 400);
});
