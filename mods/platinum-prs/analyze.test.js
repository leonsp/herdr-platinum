import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, summarize } from "./analyze.js";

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
