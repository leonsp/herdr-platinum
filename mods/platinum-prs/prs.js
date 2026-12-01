// The pull request list for the Pull Requests pane. Pure, so node --test
// covers it. No imports.

export const BUCKETS = [
  { id: "zero", label: "0 approvals" },
  { id: "one", label: ">= 1 approval" },
  { id: "two", label: ">= 2 approvals" },
];

const SEARCHES = [
  ["mine", "author:@me"],
  ["assigned", "assignee:@me"],
  ["requested", "review-requested:@me"],
];

const FIELDS = `... on PullRequest {
  url title number isDraft mergeable updatedAt
  repository { nameWithOwner }
  latestReviews(first: 30) { nodes { state author { login __typename } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
}`;

// One document, three searches, so a refresh is one gh call.
export function buildQuery() {
  const parts = SEARCHES.map(([alias, q]) =>
    `${alias}: search(query: "is:pr is:open ${q}", type: ISSUE, first: 100) { nodes { ${FIELDS} } }`);
  return `{ ${parts.join("\n")} }`;
}

const CI = { SUCCESS: "pass", FAILURE: "fail", ERROR: "fail", PENDING: "pending", EXPECTED: "pending" };

const approvals = (n) => (n.latestReviews?.nodes ?? [])
  .filter((r) => r?.state === "APPROVED" && r.author && r.author.__typename !== "Bot").length;

const ciOf = (n) => CI[n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state] ?? "none";

// Merges the three searches by url. `mine` is true for authored or assigned.
export function parse(reply) {
  const out = new Map();
  for (const [alias] of SEARCHES) {
    for (const n of reply?.data?.[alias]?.nodes ?? []) {
      if (!n?.url) continue;
      const mine = alias !== "requested";
      const seen = out.get(n.url);
      if (seen) {
        seen.mine ||= mine;
        continue;
      }
      out.set(n.url, {
        url: n.url,
        repo: n.repository?.nameWithOwner ?? "",
        number: n.number,
        title: n.title ?? "",
        draft: Boolean(n.isDraft),
        conflict: n.mergeable === "CONFLICTING",
        ci: ciOf(n),
        approvals: approvals(n),
        mine,
        updatedAt: n.updatedAt ?? "",
      });
    }
  }
  return [...out.values()];
}

const MIN = { zero: [0, 0], one: [1, Infinity], two: [2, Infinity] };

export function visible(prs, bucket, requested) {
  const [lo, hi] = MIN[bucket] ?? MIN.zero;
  return prs.filter((p) => (p.mine || requested) && p.approvals >= lo && p.approvals <= hi);
}

const needsAction = (p) => p.conflict || p.ci === "fail";

// Conflicts and CI failures first, then the longest-untouched.
export function sortPrs(prs) {
  return [...prs].sort((a, b) => Number(needsAction(b)) - Number(needsAction(a))
    || (a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0));
}
