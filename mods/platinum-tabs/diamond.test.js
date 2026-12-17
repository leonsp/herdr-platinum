import { test } from "node:test";
import assert from "node:assert/strict";
import { diamond, BLINK_MS, COLORS } from "./diamond.js";

test("working is orange and steady", () => {
  assert.deepEqual(diamond("working", false), { color: COLORS.working, visible: true });
});

test("done is blue and steady", () => {
  assert.deepEqual(diamond("done", false), { color: COLORS.done, visible: true });
});

test("blocked is red and follows the blink phase", () => {
  assert.deepEqual(diamond("blocked", true), { color: COLORS.blocked, visible: true });
  assert.deepEqual(diamond("blocked", false), { color: COLORS.blocked, visible: false });
});

test("idle and unknown states have no diamond", () => {
  assert.equal(diamond("idle", true), null);
  assert.equal(diamond(undefined, true), null);
});

test("a full blink cycle is 0.9 seconds", () => {
  assert.equal(BLINK_MS * 2, 900);
});
