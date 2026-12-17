// The Trash: rules for parking a closed tab's terminals, so what runs in it
// is not lost, and for telling what is still in the Trash.
// platinum-changes has an identical copy: a mod can't import from another.

const real = (p) => Boolean(p.terminal);
const running = (p) => real(p) && p.program && !p.program.shell;

// Does closing this tab lose a running program? Idle shells are not worth
// keeping: such a tab closes at once, as before.
export function needsTrash(tabPanes) {
  return tabPanes.some(running);
}

// What the Trash writes down about a closed tab. `born` maps a terminal to the
// moment it started: with its address it names that one terminal for good.
export function makeEntry({ tab, space, panes, born, now, id }) {
  const terms = panes.filter(real);
  const first = terms.find(running);
  return {
    id,
    name: tab.named ? tab.name : first?.program.name ?? "Terminal",
    space: space.id,
    spaceName: space.name,
    at: now,
    terminals: terms.map((p) => ({
      id: p.terminal,
      born: born.get(p.terminal) ?? null,
      program: p.program?.name ?? "Terminal",
      cwd: p.cwd ?? null,
    })),
  };
}

// The terminals of an entry that are still the parked ones: live, started when
// they were, and with no pane. `terms` maps address to { born, state }.
export function heldIds(entry, terms, paned) {
  return entry.terminals
    .filter((t) => {
      const now = terms.get(t.id);
      if (!now || (now.state != null && now.state !== "live")) return false;
      if (t.born != null && now.born != null && now.born !== t.born) return false;
      return !paned.has(t.id);
    })
    .map((t) => t.id);
}

// The list without what has ended or been given a pane again. The same list
// when nothing changed. An entry younger than `grace` ms is left alone: its
// terminals are still being parked and have their panes for a moment yet.
export function prune(list, terms, paned, { now = 0, grace = 0 } = {}) {
  let changed = false;
  const next = [];
  for (const e of list) {
    if (grace && now - e.at < grace) {
      next.push(e);
      continue;
    }
    const keep = new Set(heldIds(e, terms, paned));
    if (keep.size === e.terminals.length) {
      next.push(e);
      continue;
    }
    changed = true;
    if (keep.size) next.push({ ...e, terminals: e.terminals.filter((t) => keep.has(t.id)) });
  }
  return changed ? next : list;
}

// What runs in an entry: the first program that isn't a shell, else the shell.
export function label(entry) {
  const t = entry.terminals.find((x) => x.program && !/^(zsh|bash|fish|sh|nu|pwsh|powershell)$/i.test(x.program));
  return (t ?? entry.terminals[0])?.program ?? "Terminal";
}
