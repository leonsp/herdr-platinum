import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "./decide.js";

const file = (path) => ({ kind: "file", raw: path, path });

test("opens a Markdown file", () => {
  assert.equal(decide(file("/a/plan.md"), false), "open");
});

test("passes a URL", () => {
  assert.equal(decide({ kind: "url", raw: "https://x", url: "https://x" }, false), "pass");
});

test("passes a file with no local path", () => {
  assert.equal(decide({ kind: "file", raw: "host:/a/b.md", path: null }, false), "pass");
});

test("opens a file with no extension", () => {
  assert.equal(decide(file("/a/Makefile"), false), "open");
});

test("opens a dotfile", () => {
  assert.equal(decide(file("/a/.gitignore"), false), "open");
});

test("passes a binary extension in upper case", () => {
  assert.equal(decide(file("/a/FOO.ZIP"), false), "pass");
});

test("passes a disk image", () => {
  assert.equal(decide(file("/a/x.dmg"), false), "pass");
});

test("opens a path with spaces and unicode", () => {
  assert.equal(decide(file("/a/My Notes é.md"), false), "open");
});

test("passes a directory", () => {
  assert.equal(decide(file("/a/dir"), true), "pass");
});
