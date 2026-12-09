import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildQuery, parse, visible, sortPrs, fromExec, BUCKETS,
  hide, withoutHidden, countHidden, prune, rowTooltip, HOUR,
} from "./prs.js";

// A PullRequest node as GraphQL returns it.
const node = (over = {}) => ({
  url: "https://github.com/o/r/pull/1",
  title: "T",
  number: 1,
  isDraft: false,
  mergeable: "MERGEABLE",
  updatedAt: "2026-01-01T00:00:00Z",
  repository: { nameWithOwner: "o/r" },
  latestOpinionatedReviews: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] },
  ...over,
});
const review = (state, login = "a", type = "User") => ({ state, author: { login, __typename: type } });
const reply = (mine = [], assigned = [], requested = []) => ({
  data: { mine: { nodes: mine }, assigned: { nodes: assigned }, requested: { nodes: requested } },
});
const withReviews = (...nodes) => node({ latestOpinionatedReviews: { nodes } });
const pr = (over = {}) => ({
  url: "u", repo: "o/r", number: 1, title: "t", draft: false, conflict: false,
  ci: "pass", approvals: 0, mine: true, updatedAt: "2026-01-01T00:00:00Z", ...over,
});

test("parse counts distinct latest APPROVED reviews", () => {
  const n = withReviews(review("APPROVED", "a"), review("APPROVED", "b"), review("COMMENTED", "c"), review("CHANGES_REQUESTED", "d"));
  assert.equal(parse(reply([n]))[0].approvals, 2);
});

test("parse ignores bot approvals", () => {
  const n = withReviews(review("APPROVED", "cursor", "Bot"), review("APPROVED", "a"));
  assert.equal(parse(reply([n]))[0].approvals, 1);
});

test("parse survives a null review author", () => {
  const n = withReviews({ state: "APPROVED", author: null });
  assert.equal(parse(reply([n]))[0].approvals, 0);
});

test("parse maps CI", () => {
  const ci = (state) => parse(reply([node({ commits: { nodes: [{ commit: { statusCheckRollup: state && { state } } }] } })]))[0].ci;
  assert.equal(ci("SUCCESS"), "pass");
  assert.equal(ci("FAILURE"), "fail");
  assert.equal(ci("ERROR"), "fail");
  assert.equal(ci("PENDING"), "pending");
  assert.equal(ci("EXPECTED"), "pending");
  assert.equal(ci(null), "none");
  assert.equal(parse(reply([node({ commits: { nodes: [] } })]))[0].ci, "none");
});

test("parse flags conflict only for CONFLICTING", () => {
  const c = (m) => parse(reply([node({ mergeable: m })]))[0].conflict;
  assert.equal(c("CONFLICTING"), true);
  assert.equal(c("UNKNOWN"), false);
  assert.equal(c("MERGEABLE"), false);
});

test("parse merges the three searches by url", () => {
  const a = node({ url: "A" }), b = node({ url: "B" }), c = node({ url: "C" });
  const out = parse(reply([a], [c], [a, b]));
  assert.equal(out.length, 3);
  const by = Object.fromEntries(out.map((p) => [p.url, p.mine]));
  assert.deepEqual(by, { A: true, B: false, C: true });
});

test("parse tolerates missing aliases and non-PR nodes", () => {
  assert.deepEqual(parse({ data: null }), []);
  assert.deepEqual(parse({}), []);
  assert.deepEqual(parse(reply([{}], [], [])), []);
});

test("parse carries draft, repo, number, title and updatedAt", () => {
  const p = parse(reply([node({ isDraft: true, number: 7, title: "X", updatedAt: "Z" })]))[0];
  assert.deepEqual([p.draft, p.repo, p.number, p.title, p.updatedAt], [true, "o/r", 7, "X", "Z"]);
});

test("visible zero is exactly 0; one is >= 1; two is >= 2", () => {
  const list = [0, 1, 2, 3].map((n) => pr({ url: String(n), approvals: n }));
  const ids = (b) => visible(list, b, false).map((p) => p.approvals);
  assert.deepEqual(ids("zero"), [0]);
  assert.deepEqual(ids("one"), [1, 2, 3]);
  assert.deepEqual(ids("two"), [2, 3]);
});

test("visible hides requested-only PRs unless requested is true", () => {
  const list = [pr({ url: "m" }), pr({ url: "r", mine: false })];
  assert.deepEqual(visible(list, "zero", false).map((p) => p.url), ["m"]);
  assert.deepEqual(visible(list, "zero", true).map((p) => p.url), ["m", "r"]);
});

test("sortPrs puts conflict and CI failure first, then oldest updatedAt", () => {
  const list = [
    pr({ url: "new", updatedAt: "2026-03-01" }),
    pr({ url: "old", updatedAt: "2026-01-01" }),
    pr({ url: "conf", conflict: true, updatedAt: "2026-05-01" }),
    pr({ url: "fail", ci: "fail", updatedAt: "2026-04-01" }),
  ];
  assert.deepEqual(sortPrs(list).map((p) => p.url), ["fail", "conf", "old", "new"]);
  assert.equal(list[0].url, "new");
});

test("buildQuery names the three searches", () => {
  const q = buildQuery();
  for (const s of ["author:@me", "assignee:@me", "review-requested:@me"]) assert.ok(q.includes(s), s);
});

test("BUCKETS has the three labels in order", () => {
  assert.deepEqual(BUCKETS.map((b) => b.label), ["0 approvals", ">= 1 approval", ">= 2 approvals"]);
  assert.deepEqual(BUCKETS.map((b) => b.id), ["zero", "one", "two"]);
});

test("buildQuery asks for opinionated reviews, so a comment keeps an approval", () => {
  assert.ok(buildQuery().includes("latestOpinionatedReviews"));
  assert.ok(!buildQuery().includes("latestReviews"));
});

test("fromExec reports gh's stderr on a non-zero exit", () => {
  const r = fromExec({ code: 4, stdout: "", stderr: "To get started with GitHub CLI, run: gh auth login\nmore" });
  assert.equal(r.prs, null);
  assert.equal(r.error, "To get started with GitHub CLI, run: gh auth login");
});

test("fromExec names the exit code when stderr is empty", () => {
  assert.equal(fromExec({ code: 127, stdout: "", stderr: "" }).error, "gh exited with 127");
});

test("fromExec reports an unreadable reply", () => {
  assert.equal(fromExec({ code: 0, stdout: "<html>", stderr: "" }).error, "GitHub sent an unreadable reply");
});

test("fromExec keeps partial data and warns about the errors", () => {
  const body = { ...reply([node()]), errors: [{ message: "SAML enforcement" }] };
  const r = fromExec({ code: 0, stdout: JSON.stringify(body), stderr: "" });
  assert.equal(r.prs.length, 1);
  assert.equal(r.error, "Some results are missing: SAML enforcement");
});

test("fromExec returns null prs when errors come with no data", () => {
  const r = fromExec({ code: 0, stdout: JSON.stringify({ data: null, errors: [{ message: "bad" }] }), stderr: "" });
  assert.equal(r.prs, null);
  assert.equal(r.error, "bad");
});

test("fromExec returns prs and no error on success", () => {
  const r = fromExec({ code: 0, stdout: JSON.stringify(reply([node()])), stderr: "" });
  assert.equal(r.prs.length, 1);
  assert.equal(r.error, null);
});

test("buildQuery leaves out archived repos in every search", () => {
  const q = buildQuery();
  assert.equal(q.split("archived:false").length - 1, 3);
});

const commitAt = (committedDate) => [{ commit: { committedDate, statusCheckRollup: { state: "SUCCESS" } } }];
const dated = (state, submittedAt, login = "a") => ({ ...review(state, login), submittedAt });

test("buildQuery asks for review times and the commit date", () => {
  const q = buildQuery();
  assert.ok(q.includes("submittedAt"));
  assert.ok(q.includes("committedDate"));
});

test("parse counts only approvals newer than the last commit", () => {
  const n = node({
    commits: { nodes: commitAt("2026-02-01T00:00:00Z") },
    latestOpinionatedReviews: { nodes: [
      dated("APPROVED", "2026-01-31T00:00:00Z", "old"),
      dated("APPROVED", "2026-02-01T00:00:00Z", "same"),
      dated("APPROVED", "2026-02-02T00:00:00Z", "new"),
    ] },
  });
  assert.equal(parse(reply([n]))[0].approvals, 1);
});

test("parse counts every approval when the commit date is unknown", () => {
  const n = node({ latestOpinionatedReviews: { nodes: [dated("APPROVED", "2026-01-01T00:00:00Z")] } });
  assert.equal(parse(reply([n]))[0].approvals, 1);
});

test("parse drops an approval with no time when the commit date is known", () => {
  const n = node({ commits: { nodes: commitAt("2026-02-01T00:00:00Z") }, latestOpinionatedReviews: { nodes: [review("APPROVED")] } });
  assert.equal(parse(reply([n]))[0].approvals, 0);
});

test("hide stores an expiry and drops expired entries", () => {
  const now = 1000;
  const m = hide({ gone: 500, kept: 2000 }, "u", HOUR, now);
  assert.deepEqual(m, { kept: 2000, u: now + HOUR });
});

test("hide with Infinity stores a value JSON can hold", () => {
  const m = hide({}, "u", Infinity, 0);
  assert.equal(JSON.parse(JSON.stringify(m)).u, m.u);
  assert.ok(m.u > Date.now() * 1000);
});

test("withoutHidden filters live entries only", () => {
  const list = [pr({ url: "a" }), pr({ url: "b" }), pr({ url: "c" })];
  const hidden = { a: 2000, b: 500 };
  assert.deepEqual(withoutHidden(list, hidden, 1000).map((p) => p.url), ["b", "c"]);
});

test("countHidden counts hidden PRs that are in the list", () => {
  const list = [pr({ url: "a" }), pr({ url: "b" })];
  assert.equal(countHidden(list, { a: 2000, zzz: 2000, b: 500 }, 1000), 1);
});

test("prune drops expired entries and PRs no longer open", () => {
  const list = [pr({ url: "a" }), pr({ url: "b" })];
  assert.deepEqual(prune({ a: 2000, b: 500, gone: 2000 }, list, 1000), { a: 2000 });
});

test("parse lists the logins of current approvers, in review order", () => {
  const n = withReviews(review("APPROVED", "b"), review("CHANGES_REQUESTED", "x"), review("APPROVED", "a"), review("APPROVED", "bot", "Bot"));
  assert.deepEqual(parse(reply([n]))[0].approvers, ["b", "a"]);
});

test("parse leaves stale approvers out of the list", () => {
  const n = node({
    commits: { nodes: commitAt("2026-02-01T00:00:00Z") },
    latestOpinionatedReviews: { nodes: [
      dated("APPROVED", "2026-01-31T00:00:00Z", "old"),
      dated("APPROVED", "2026-02-02T00:00:00Z", "new"),
    ] },
  });
  assert.deepEqual(parse(reply([n]))[0].approvers, ["new"]);
});

test("rowTooltip shows the PR, then one approver per line", () => {
  const p = pr({ repo: "o/r", number: 7, title: "Fix", approvers: ["a", "b"] });
  assert.equal(rowTooltip(p), "o/r#7 Fix\nApproved by:\na\nb");
});

test("rowTooltip is one line when nobody approved", () => {
  assert.equal(rowTooltip(pr({ repo: "o/r", number: 7, title: "Fix", approvers: [] })), "o/r#7 Fix");
  assert.equal(rowTooltip(pr({ repo: "o/r", number: 7, title: "Fix" })), "o/r#7 Fix");
});
