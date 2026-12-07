// Size analysis for one pull request. Pure, so node --test covers it. No
// imports.

// Lines in these files are not read by a person: lockfiles, generated code,
// snapshots, minified bundles, vendored trees.
const EXCLUDED = [
  /(^|\/)(go\.sum|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock)$/i,
  /\.pb\.go$/i,
  /_generated\.go$/i,
  /\.snap$/i,
  /\.min\.(js|css)$/i,
  /(^|\/)vendor\//,
];

// Test data a test reads. Checked before tests, so testdata/x.json is a
// fixture, not a test.
const FIXTURES = [
  /(^|\/)(testdata|fixtures|__fixtures__)\//i,
  /(^|\/)src\/test\/resources\//i,
];

const DOCS_EXT = new Set(["md", "rst", "adoc", "txt"]);
const DOCS_NAME = /^(license|licence|notice|changelog|authors|contributing)$/i;

const TESTS = [
  /(^|\/)(tests?|__tests__)\//i,
  /(^|\/)src\/test\//i,
  /_test\.[a-z0-9]+$/i,
  /\.(test|spec)\.[a-z0-9]+$/i,
  /(^|\/)test_[^/]+$/i,
];

// Extension to [technology, type]. A missing type is code.
const EXT = {
  go: ["Go"], js: ["JavaScript"], mjs: ["JavaScript"], cjs: ["JavaScript"],
  jsx: ["JavaScript"], ts: ["TypeScript"], tsx: ["TypeScript"],
  py: ["Python"], rb: ["Ruby"], java: ["Java"], kt: ["Kotlin"],
  rs: ["Rust"], c: ["C"], h: ["C"], cpp: ["C++"], cc: ["C++"], hpp: ["C++"],
  cs: ["C#"], swift: ["Swift"], sh: ["Shell"], bash: ["Shell"],
  zsh: ["Shell"], sql: ["SQL"], tf: ["Terraform"], tfvars: ["Terraform"],
  css: ["CSS"], scss: ["CSS"], html: ["HTML"], svg: ["SVG"],
  md: ["Markdown"], rst: ["reStructuredText"], adoc: ["AsciiDoc"],
  txt: ["Text"],
  json: ["JSON", "config"], yml: ["YAML", "config"], yaml: ["YAML", "config"],
  toml: ["TOML", "config"], ini: ["INI", "config"], xml: ["XML", "config"],
  properties: ["Properties", "config"],
};

const NAMES = {
  dockerfile: ["Docker"], makefile: ["Make"],
};

const extOf = (base) => {
  const i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i + 1).toLowerCase() : "";
};

// Returns { tech, type } or { excluded: true }. Order: excluded, fixtures,
// docs, tests, then the extension's own type.
export function classify(path) {
  if (EXCLUDED.some((re) => re.test(path))) return { excluded: true };
  const base = path.split("/").pop();
  const ext = extOf(base);
  const known = EXT[ext] ?? NAMES[base.toLowerCase()];
  const tech = known?.[0] ?? "Other";
  if (FIXTURES.some((re) => re.test(path))) return { tech, type: "fixtures" };
  if (DOCS_EXT.has(ext) || (!ext && DOCS_NAME.test(base))) return { tech, type: "docs" };
  if (TESTS.some((re) => re.test(path))) return { tech, type: "tests" };
  return { tech, type: known?.[1] ?? "code" };
}

// One JSON object per line, so paged output parses line by line. A GUI
// app's PATH lacks Homebrew, where gh usually lives. Run as
// sh -c FILES_CMD files REPO NUMBER.
export const FILES_CMD = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"; '
  + 'gh api --paginate "repos/$1/pulls/$2/files?per_page=100" '
  + "--jq '.[] | {path: .filename, additions, deletions}'";

export function repoAndNumber(url) {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/.exec(url ?? "");
  return m ? { repo: m[1], number: Number(m[2]) } : null;
}

// The files endpoint stops at 3000 files.
const FILE_CAP = 3000;

// Turns gh's exec result into { files, partial, error }. exec resolves on a
// non-zero exit, so the exit code is checked first.
export function fromExec({ code, stdout, stderr }) {
  if (code !== 0) {
    const line = String(stderr ?? "").trim().split("\n")[0];
    return { files: null, partial: false, error: line || `gh exited with ${code}` };
  }
  try {
    const files = String(stdout ?? "").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
    return { files, partial: files.length >= FILE_CAP, error: null };
  } catch {
    return { files: null, partial: false, error: "GitHub sent an unreadable reply" };
  }
}

const HOUR = 3600000;

export const fresh = (entry, now = Date.now()) => Boolean(entry) && now - entry.at < HOUR;

const live = (cache, now) => Object.fromEntries(
  Object.entries(cache ?? {}).filter(([, e]) => fresh(e, now)));

// Returns a new cache with `url` set and stale entries dropped.
export const store = (cache, url, result, now = Date.now()) =>
  ({ ...live(cache, now), [url]: { at: now, result } });

// Drops stale entries and entries for PRs that are no longer open.
export function prune(cache, openUrls, now = Date.now()) {
  const open = new Set(openUrls);
  return Object.fromEntries(Object.entries(live(cache, now)).filter(([u]) => open.has(u)));
}

const num = (n) => n.toLocaleString("en-US");
export const pct = (share) => (share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

// One line for Slack: totals, then the rows whose key is in `keys`.
export function summaryLine(result, keys) {
  const rows = result.rows.filter((r) => keys.includes(r.key))
    .map((r) => `${r.tech} ${r.type} ${pct(r.share)}`);
  return [`+${num(result.additions)} -${num(result.deletions)}`, ...rows].join(" · ");
}

// files: [{ path, additions, deletions }]. Share is of lines to review,
// that is all changed lines minus excluded files. Files with no changed
// lines (binary, mode change, pure rename) are skipped.
export function summarize(files, partial = false) {
  let additions = 0;
  let deletions = 0;
  let excluded = 0;
  const groups = new Map();
  for (const file of files) {
    const lines = file.additions + file.deletions;
    if (lines === 0) continue;
    additions += file.additions;
    deletions += file.deletions;
    const c = classify(file.path);
    if (c.excluded) {
      excluded += lines;
      continue;
    }
    const key = `${c.tech}/${c.type}`;
    const row = groups.get(key) ?? { key, tech: c.tech, type: c.type, lines: 0 };
    row.lines += lines;
    groups.set(key, row);
  }
  const changed = additions + deletions;
  const review = changed - excluded;
  const rows = [...groups.values()]
    .map((r) => ({ ...r, share: r.lines / review }))
    .sort((a, b) => b.lines - a.lines || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { additions, deletions, changed, review, excluded, partial, rows };
}
