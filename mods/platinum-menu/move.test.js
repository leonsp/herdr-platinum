import { test } from "node:test";
import assert from "node:assert/strict";
import { targets, keepPlan, newSpaceName } from "./move.js";

test("newSpaceName carries over a chosen tab name", () => {
  assert.equal(newSpaceName("build"), "build");
});

test("newSpaceName is undefined for a numbered, empty or missing name", () => {
  assert.equal(newSpaceName("3"), undefined);
  assert.equal(newSpaceName(""), undefined);
  assert.equal(newSpaceName(undefined), undefined);
});

const space = (id, name, machine) => ({ id, name, machine });

test("targets lists the other spaces on the same machine, in order", () => {
  const all = [space("a", "A"), space("b", "B"), space("c", "C", "remote"), space("d", "D")];
  assert.deepEqual(targets(all, "a"), [
    { id: "b", name: "B" },
    { id: "d", name: "D" },
  ]);
});

test("targets is empty with only one space", () => {
  assert.deepEqual(targets([space("a", "A")], "a"), []);
});

test("targets is empty when the source is unknown", () => {
  assert.deepEqual(targets([space("a", "A")], "zzz"), []);
});

test("keepPlan makes the first terminal a tab and the rest go right", () => {
  assert.deepEqual(keepPlan(["a", "b", "c"]), [
    { terminal: "a", place: "tab" },
    { terminal: "b", place: "right" },
    { terminal: "c", place: "right" },
  ]);
});

test("keepPlan is empty for no terminals", () => {
  assert.deepEqual(keepPlan([]), []);
});
