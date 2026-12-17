import { test } from "node:test";
import assert from "node:assert/strict";
import { needsTrash, makeEntry, heldIds, prune, label } from "./trash.js";

const shell = { name: "zsh", shell: true };
const claude = { name: "Claude Code", shell: false };
const pane = (terminal, program, extra = {}) => ({ pane: `p-${terminal}`, tab: "t1", terminal, program, cwd: "/w", ...extra });

test("a tab of idle shells closes straight away", () => {
  assert.equal(needsTrash([pane("a", shell), pane("b", shell)]), false);
});

test("a tab with a running program goes to the Trash", () => {
  assert.equal(needsTrash([pane("a", shell), pane("b", claude)]), true);
});

test("mod panes and unknown programs do not count", () => {
  assert.equal(needsTrash([{ pane: "m", tab: "t1", terminal: null }, pane("a", null)]), false);
});

test("an entry names the terminals with their birth time and program", () => {
  const e = makeEntry({
    tab: { id: "t1", name: "work", named: true, index: 2 },
    space: { id: "s1", name: "api" },
    panes: [pane("a", claude), pane("b", shell)],
    born: new Map([["a", 100], ["b", 200]]),
    now: 5000,
    id: "x1",
  });
  assert.equal(e.id, "x1");
  assert.equal(e.name, "work");
  assert.equal(e.space, "s1");
  assert.equal(e.spaceName, "api");
  assert.equal(e.at, 5000);
  assert.deepEqual(e.terminals, [
    { id: "a", born: 100, program: "Claude Code", cwd: "/w" },
    { id: "b", born: 200, program: "zsh", cwd: "/w" },
  ]);
});

test("an unnamed tab is called after its first running program", () => {
  const e = makeEntry({
    tab: { id: "t1", name: "1", named: false, index: 1 },
    space: { id: "s1", name: "api" },
    panes: [pane("b", shell), pane("a", claude)],
    born: new Map(),
    now: 1,
    id: "x",
  });
  assert.equal(e.name, "Claude Code");
});

const entry = { id: "x", terminals: [{ id: "a", born: 1 }, { id: "b", born: 2 }] };
const live = (born, state = "live") => ({ born, state });

test("a terminal is held while live, the same one, and without a pane", () => {
  const terms = new Map([["a", live(1)], ["b", live(2)]]);
  assert.deepEqual(heldIds(entry, terms, new Set()), ["a", "b"]);
});

test("a terminal that has a pane again is not held", () => {
  const terms = new Map([["a", live(1)], ["b", live(2)]]);
  assert.deepEqual(heldIds(entry, terms, new Set(["a"])), ["b"]);
});

test("a new terminal at the same address is not the parked one", () => {
  const terms = new Map([["a", live(99)], ["b", live(2)]]);
  assert.deepEqual(heldIds(entry, terms, new Set()), ["b"]);
});

test("an ended terminal is not held", () => {
  const terms = new Map([["a", live(1, "exited")], ["b", live(2)]]);
  assert.deepEqual(heldIds(entry, terms, new Set()), ["b"]);
});

test("prune drops what is no longer held and empty entries", () => {
  const terms = new Map([["b", live(2)]]);
  const out = prune([entry, { id: "y", terminals: [{ id: "z", born: 1 }] }], terms, new Set());
  assert.deepEqual(out, [{ id: "x", terminals: [{ id: "b", born: 2 }] }]);
});

test("prune returns the same list when nothing changed", () => {
  const terms = new Map([["a", live(1)], ["b", live(2)]]);
  const list = [entry];
  assert.equal(prune(list, terms, new Set()), list);
});

test("a new entry is left alone while its terminals are still being parked", () => {
  const fresh = { id: "n", at: 9000, terminals: [{ id: "a", born: 1 }] };
  const terms = new Map([["a", live(1)]]);
  const paned = new Set(["a"]);
  const list = [fresh];
  assert.equal(prune(list, terms, paned, { now: 12000, grace: 10000 }), list);
  assert.deepEqual(prune(list, terms, paned, { now: 20000, grace: 10000 }), []);
});

test("a label says what runs in the entry", () => {
  assert.equal(label({ terminals: [{ program: "zsh" }, { program: "Claude Code" }] }), "Claude Code");
  assert.equal(label({ terminals: [{ program: "zsh" }] }), "zsh");
});
