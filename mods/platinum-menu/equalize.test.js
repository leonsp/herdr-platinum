import { test } from "node:test";
import assert from "node:assert/strict";
import { equalizePlan } from "./equalize.js";

const pane = (id, size, content = { terminal: id }) => ({ id, type: "block", size, content });
const split = (id, type, children, size) => ({ id, type, children, size });
const doc = (root) => ({ spaces: [{ id: "space", tabs: [{ id: "tab", root }] }] });

test("equalizes a row with unequal weights and a fixed-width pane", () => {
  const root = split("row", "row", [pane("a", { weight: 3 }), pane("b", { px: 350 }), pane("c")]);
  assert.deepEqual(equalizePlan(doc(root), { id: "space" }, "tab", ["a", "b", "c"]), [
    { id: "a", weight: 1 },
    { id: "b", weight: 1 },
    { id: "c", weight: 1 },
  ]);
});

test("weights each side of a split by its pane count, nested", () => {
  const root = split("row", "row", [
    pane("a"),
    split("stacked", "column", [pane("b", { weight: 3 }), pane("c", undefined, { mod: "x" })]),
  ]);
  assert.deepEqual(equalizePlan(doc(root), { id: "space" }, "tab", ["a", "b", "c"]), [
    { id: "b", weight: 1 },
    { id: "c", weight: 1 },
    { id: "a", weight: 1 },
    { id: "stacked", weight: 2 },
  ]);
});

test("qualifies remote ids with the machine prefix", () => {
  const root = split("row", "row", [pane("a"), pane("b", { weight: 2 })]);
  const plan = equalizePlan(doc(root), { id: "box/space", machine: "box" }, "box/tab", ["box/a", "box/b"]);
  assert.deepEqual(plan, [
    { id: "box/a", weight: 1 },
    { id: "box/b", weight: 1 },
  ]);
});

test("plans nothing when already balanced", () => {
  const root = split("row", "row", [pane("a", { weight: 0.5 }), pane("b", { weight: 0.5 })]);
  assert.deepEqual(equalizePlan(doc(root), { id: "space" }, "tab", ["a", "b"]), []);
});

test("rejects a stale pane order", () => {
  const root = split("row", "row", [pane("a"), pane("b")]);
  assert.throws(() => equalizePlan(doc(root), { id: "space" }, "tab", ["b", "a"]), /Panes changed/);
});

test("rejects a missing tab", () => {
  assert.throws(() => equalizePlan(doc(pane("a")), { id: "space" }, "nope", ["a"]), /Unexpected split tree/);
});
