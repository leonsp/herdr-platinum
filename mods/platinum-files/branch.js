// The file set for the Files panel's Branch mode: what a PR would show, plus
// uncommitted work. Pure, so node --test covers it. No imports.

const LETTERS = ["A", "M", "D", "U"];

// Parses `git diff --name-status -z --no-renames`: "A\0path\0M\0path\0".
export function parseNameStatus(stdout) {
  const fields = stdout.split("\0"), out = new Map();
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const letter = fields[i][0];
    out.set(fields[i + 1], LETTERS.includes(letter) ? letter : "M");
  }
  return out;
}

// Merges the committed diff with uncommitted marks, both keyed by path.
export function mergeMarks(committed, dirty) {
  const out = new Map(committed);
  for (const [path, mark] of dirty) {
    const before = committed.get(path);
    if (mark === "D") out.set(path, "D");
    else if (before === "A") out.set(path, "A");
    else if (before === "D") out.set(path, "M");
    else out.set(path, mark);
  }
  return out;
}

// Git paths are relative to the repo top; the panel's root may be a subfolder.
// Keeps the paths under `prefix` ("app/", or "" at the top) and strips it.
export function scopeTo(files, prefix) {
  const out = new Map();
  for (const [path, mark] of files) if (path.startsWith(prefix)) out.set(path.slice(prefix.length), mark);
  return out;
}

const byName =(a, b) => a.name.localeCompare(b.name);

// Tree rows from a path→mark map. Every folder on a path is a row, open
// unless it is in `closed`. Folders come before files at each level.
export function branchRows(files, closed) {
  const root = { dirs: new Map(), files: [] };
  for (const [path, mark] of files) {
    const parts = path.split("/"), name = parts.pop();
    let node = root;
    for (const part of parts) {
      if (!node.dirs.has(part)) node.dirs.set(part, { dirs: new Map(), files: [] });
      node = node.dirs.get(part);
    }
    node.files.push({ name, mark });
  }
  const out = [];
  const walk = (node, prefix, depth) => {
    for (const [name, child] of [...node.dirs].sort(([a], [b]) => a.localeCompare(b))) {
      const path = prefix ? `${prefix}/${name}` : name, open = !closed.has(path);
      out.push({ path, name, depth, dir: true, open, mark: null });
      if (open) walk(child, path, depth + 1);
    }
    for (const f of [...node.files].sort(byName)) {
      out.push({ path: prefix ? `${prefix}/${f.name}` : f.name, name: f.name, depth, dir: false, open: false, mark: f.mark });
    }
  };
  walk(root, "", 0);
  return out;
}

export const branchAvailable = (hasBase, files) => hasBase && files.size > 0;
