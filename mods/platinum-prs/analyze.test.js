import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classify, summarize, repoAndNumber, fromExec, fresh, store, prune,
  summaryLine, FILES_CMD,
} from "./analyze.js";

const MIN = 60000;

const is = (path, tech, type) => assert.deepEqual(classify(path), { tech, type }, path);
const out = (path) => assert.deepEqual(classify(path), { excluded: true }, path);
const f = (path, additions, deletions = 0) => ({ path, additions, deletions });

test("classify: Go code and tests", () => {
  is("pkg/a.go", "Go", "code");
  is("pkg/a_test.go", "Go", "tests");
});

test("classify: JS and TS tests, Python tests", () => {
  is("a.test.js", "JavaScript", "tests");
  is("a.spec.ts", "TypeScript", "tests");
  is("src/__tests__/a.ts", "TypeScript", "tests");
  is("a.b.test.ts", "TypeScript", "tests");
  is("test_x.py", "Python", "tests");
  is("tests/x.py", "Python", "tests");
});

test("classify: fixtures win over tests", () => {
  is("testdata/x.json", "JSON", "fixtures");
  is("src/test/resources/a.xml", "XML", "fixtures");
  is("__fixtures__/a.js", "JavaScript", "fixtures");
  is("x.json", "JSON", "config");
});

test("classify: docs", () => {
  is("docs/guide.md", "Markdown", "docs");
  is("README.md", "Markdown", "docs");
  is("a.rst", "reStructuredText", "docs");
});

test("classify: config and code by extension", () => {
  is("ci.yml", "YAML", "config");
  is("main.tf", "Terraform", "code");
  is("Dockerfile", "Docker", "code");
  is("Makefile", "Make", "code");
});

test("classify: excluded files", () => {
  for (const p of ["go.sum", "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
    "Cargo.lock", "a.pb.go", "a_generated.go", "a.snap", "a.min.js", "vendor/x/y.go"]) out(p);
});

test("classify: odd names", () => {
  is("A.GO", "Go", "code");
  is("LICENSE", "Other", "docs");
  is("foo.xyz", "Other", "code");
});

test("summarize: rows sort by share descending, shares sum to 1", () => {
  const s = summarize([f("a.go", 10), f("b_test.go", 30), f("c.md", 60)]);
  assert.deepEqual(s.rows.map((r) => r.key), ["Markdown/docs", "Go/tests", "Go/code"]);
  assert.equal(s.rows[0].share, 0.6);
  assert.ok(Math.abs(s.rows.reduce((n, r) => n + r.share, 0) - 1) < 1e-9);
});

test("summarize: ties sort by lines then key", () => {
  const s = summarize([f("b.go", 5), f("a.py", 5)]);
  assert.deepEqual(s.rows.map((r) => r.key), ["Go/code", "Python/code"]);
});

test("summarize: excluded count in changed, not in review or rows", () => {
  const s = summarize([f("a.go", 10, 5), f("go.sum", 100, 20)]);
  assert.equal(s.additions, 110);
  assert.equal(s.deletions, 25);
  assert.equal(s.changed, 135);
  assert.equal(s.excluded, 120);
  assert.equal(s.review, 15);
  assert.equal(s.rows.length, 1);
  assert.equal(s.rows[0].lines, 15);
});

test("summarize: zero-line files are skipped", () => {
  const s = summarize([f("a.go", 0, 0), f("b.go", 4)]);
  assert.deepEqual(s.rows.map((r) => r.lines), [4]);
});

test("summarize: only excluded files has no NaN", () => {
  const s = summarize([f("go.sum", 50, 5)]);
  assert.equal(s.review, 0);
  assert.deepEqual(s.rows, []);
  assert.equal(s.changed, 55);
});

test("summarize: partial flag passes through", () => {
  assert.equal(summarize([f("a.go", 1)], true).partial, true);
  assert.equal(summarize([f("a.go", 1)]).partial, false);
});

test("FILES_CMD pages through the pulls files endpoint, 100 a page", () => {
  assert.match(FILES_CMD, /gh api --paginate "repos\/\$1\/pulls\/\$2\/files\?per_page=100"/);
});

test("repoAndNumber: reads owner/repo and number", () => {
  assert.deepEqual(repoAndNumber("https://github.com/o/r.x/pull/12"), { repo: "o/r.x", number: 12 });
  assert.equal(repoAndNumber("https://github.com/o/r/issues/12"), null);
});

const ndjson = (n) => Array.from({ length: n }, (_, i) =>
  JSON.stringify({ path: `f${i}.go`, additions: 1, deletions: 0 })).join("\n");

test("fromExec: one JSON object per line", () => {
  const r = fromExec({ code: 0, stdout: ndjson(2), stderr: "" });
  assert.equal(r.files.length, 2);
  assert.deepEqual(r.files[0], { path: "f0.go", additions: 1, deletions: 0 });
  assert.equal(r.partial, false);
  assert.equal(r.error, null);
});

test("fromExec: nonzero exit gives the first stderr line", () => {
  const r = fromExec({ code: 1, stdout: "", stderr: "boom\nmore" });
  assert.deepEqual(r, { files: null, partial: false, error: "boom" });
});

test("fromExec: unparseable output", () => {
  const r = fromExec({ code: 0, stdout: "<html>", stderr: "" });
  assert.equal(r.files, null);
  assert.equal(r.error, "GitHub sent an unreadable reply");
});

test("fromExec: 3000 files is partial, 2999 is not", () => {
  assert.equal(fromExec({ code: 0, stdout: ndjson(3000), stderr: "" }).partial, true);
  assert.equal(fromExec({ code: 0, stdout: ndjson(2999), stderr: "" }).partial, false);
});

test("fresh: under an hour is fresh", () => {
  const now = 10 * 60 * MIN;
  assert.equal(fresh({ at: now - 59 * MIN }, now), true);
  assert.equal(fresh({ at: now - 61 * MIN }, now), false);
  assert.equal(fresh(undefined, now), false);
});

test("store: sets the entry and drops stale siblings", () => {
  const now = 10 * 60 * MIN;
  const cache = { old: { at: now - 120 * MIN, result: 1 }, keep: { at: now - 5 * MIN, result: 2 } };
  const out = store(cache, "u", { n: 3 }, now);
  assert.deepEqual(Object.keys(out).sort(), ["keep", "u"]);
  assert.deepEqual(out.u, { at: now, result: { n: 3 } });
});

test("prune: drops stale entries and PRs no longer open", () => {
  const now = 10 * 60 * MIN;
  const cache = {
    a: { at: now - 5 * MIN, result: 1 },
    b: { at: now - 5 * MIN, result: 2 },
    c: { at: now - 120 * MIN, result: 3 },
  };
  assert.deepEqual(Object.keys(prune(cache, ["a", "c"], now)), ["a"]);
});

test("summaryLine: totals and the chosen rows", () => {
  const s = summarize([f("a.go", 410, 0), f("a_test.go", 280, 0), f("c.md", 310, 124)]);
  assert.equal(summaryLine(s, ["Go/code", "Go/tests"]), "+1,000 -124 · Go code 36% · Go tests 25%");
});

test("summaryLine: no rows ticked gives totals only", () => {
  const s = summarize([f("a.go", 5, 1)]);
  assert.equal(summaryLine(s, []), "+5 -1");
});

test("summaryLine: a share under half a percent prints <1%", () => {
  const s = summarize([f("a.go", 1000), f("b.py", 3)]);
  assert.equal(summaryLine(s, ["Python/code"]), "+1,003 -0 · Python code <1%");
});
