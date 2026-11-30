import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNameStatus, mergeMarks, scopeTo, branchRows, branchAvailable } from "./branch.js";

const map = (pairs) => new Map(pairs);

test("parses name-status output", () => {
  assert.deepEqual(parseNameStatus("A\0docs/a.md\0M\0b.js\0D\0c.js\0"),
    map([["docs/a.md", "A"], ["b.js", "M"], ["c.js", "D"]]));
});

test("maps a type change to M", () => {
  assert.equal(parseNameStatus("T\0x\0").get("x"), "M");
});

test("parses empty output to an empty map", () => {
  assert.equal(parseNameStatus("").size, 0);
});

test("committed A stays A over uncommitted M", () => {
  assert.equal(mergeMarks(map([["a", "A"]]), map([["a", "M"]])).get("a"), "A");
});

test("uncommitted D wins over committed A", () => {
  assert.equal(mergeMarks(map([["a", "A"]]), map([["a", "D"]])).get("a"), "D");
});

test("committed D with uncommitted A becomes M", () => {
  assert.equal(mergeMarks(map([["a", "D"]]), map([["a", "A"]])).get("a"), "M");
});

test("committed-only mark is kept", () => {
  assert.equal(mergeMarks(map([["a", "M"]]), map()).get("a"), "M");
});

test("uncommitted-only mark is kept", () => {
  assert.equal(mergeMarks(map(), map([["a", "A"]])).get("a"), "A");
});

const files = map([["docs/specs/a.md", "A"], ["docs/specs/b.md", "M"], ["z.js", "M"]]);

test("builds open folder rows before files", () => {
  const rows = branchRows(files, new Set());
  assert.deepEqual(rows.map((r) => [r.path, r.depth, r.dir, r.mark]), [
    ["docs", 0, true, null],
    ["docs/specs", 1, true, null],
    ["docs/specs/a.md", 2, false, "A"],
    ["docs/specs/b.md", 2, false, "M"],
    ["z.js", 0, false, "M"],
  ]);
});

test("hides the children of a closed folder", () => {
  const rows = branchRows(files, new Set(["docs"]));
  assert.deepEqual(rows.map((r) => [r.path, r.open]), [["docs", false], ["z.js", false]]);
});

test("keeps the folder of a deleted file", () => {
  const rows = branchRows(map([["old/x.js", "D"]]), new Set());
  assert.deepEqual(rows.map((r) => [r.path, r.mark]), [["old", null], ["old/x.js", "D"]]);
});

test("scopes repo paths to a subfolder and strips the prefix", () => {
  const all = map([["app/a.js", "M"], ["app/sub/b.js", "A"], ["other/c.js", "D"]]);
  assert.deepEqual(scopeTo(all, "app/"), map([["a.js", "M"], ["sub/b.js", "A"]]));
});

test("an empty prefix keeps every path", () => {
  const all = map([["a.js", "M"]]);
  assert.deepEqual(scopeTo(all, ""), all);
});

test("branch mode needs a base and at least one file", () => {
  assert.equal(branchAvailable(false, files), false);
  assert.equal(branchAvailable(true, map()), false);
  assert.equal(branchAvailable(true, files), true);
});
