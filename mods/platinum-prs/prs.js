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
  latestOpinionatedReviews(first: 30) { nodes { state submittedAt author { login __typename } } }
  commits(last: 1) { nodes { commit { committedDate statusCheckRollup { state } } } }
}`;

// One document, three searches, so a refresh is one gh call.
export function buildQuery() {
  const parts = SEARCHES.map(([alias, q]) =>
    `${alias}: search(query: "is:pr is:open archived:false ${q}", type: ISSUE, first: 100) { nodes { ${FIELDS} } }`);
  return `{ ${parts.join("\n")} }`;
}

const CI = { SUCCESS: "pass", FAILURE: "fail", ERROR: "fail", PENDING: "pending", EXPECTED: "pending" };

// Logins of the current approvers. Opinionated reviews leave out COMMENTED,
// so an approver who later replies to a thread still counts. Only approvals
// submitted after the head commit count; ISO timestamps compare as strings.
const approvers = (n) => {
  const head = n.commits?.nodes?.[0]?.commit?.committedDate;
  return (n.latestOpinionatedReviews?.nodes ?? [])
    .filter((r) => r?.state === "APPROVED" && r.author?.login && r.author.__typename !== "Bot"
      && (!head || (r.submittedAt ?? "") > head))
    .map((r) => r.author.login);
};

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
      const list = approvers(n);
      out.set(n.url, {
        url: n.url,
        repo: n.repository?.nameWithOwner ?? "",
        number: n.number,
        title: n.title ?? "",
        draft: Boolean(n.isDraft),
        conflict: n.mergeable === "CONFLICTING",
        ci: ciOf(n),
        approvers: list,
        approvals: list.length,
        mine,
        updatedAt: n.updatedAt ?? "",
      });
    }
  }
  return [...out.values()];
}

// Turns gh's exec result into { prs, error }. exec resolves on a non-zero
// exit, so the exit code is checked first. Partial data from GitHub is kept
// and the errors become a warning; prs is null only when nothing usable came
// back, and the caller then keeps its last list.
export function fromExec({ code, stdout, stderr }) {
  if (code !== 0) {
    const line = String(stderr ?? "").trim().split("\n")[0];
    return { prs: null, error: line || `gh exited with ${code}` };
  }
  let body;
  try { body = JSON.parse(stdout); } catch { return { prs: null, error: "GitHub sent an unreadable reply" }; }
  const message = body?.errors?.[0]?.message;
  if (!body?.data) return { prs: null, error: message ?? "GitHub sent no data" };
  return { prs: parse(body), error: message ? `Some results are missing: ${message}` : null };
}

// The row tooltip: the PR, then one current approver per line.
export const rowTooltip = (p) => [`${p.repo}#${p.number} ${p.title}`,
  ...(p.approvers?.length ? ["Approved by:", ...p.approvers] : [])].join("\n");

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

export const HOUR = 3600000;
export const DAY = 24 * HOUR;
// Remove: hidden until the PR closes. JSON can't hold Infinity.
const FOREVER = Number.MAX_SAFE_INTEGER;

const live = (hidden, url, now) => (hidden?.[url] ?? 0) > now;

// Returns a new { url: expiryMs } map with `url` added and expired entries
// dropped. A ms of Infinity hides until the PR closes.
export function hide(hidden, url, ms, now = Date.now()) {
  const out = Object.fromEntries(Object.entries(hidden ?? {}).filter(([, t]) => t > now));
  out[url] = ms === Infinity ? FOREVER : now + ms;
  return out;
}

export const withoutHidden = (prs, hidden, now = Date.now()) =>
  prs.filter((p) => !live(hidden, p.url, now));

export const countHidden = (prs, hidden, now = Date.now()) =>
  prs.filter((p) => live(hidden, p.url, now)).length;

// Drops expired entries and entries for PRs that are no longer open.
export function prune(hidden, prs, now = Date.now()) {
  const open = new Set(prs.map((p) => p.url));
  return Object.fromEntries(Object.entries(hidden ?? {}).filter(([u, t]) => t > now && open.has(u)));
}
