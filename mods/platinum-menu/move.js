// Planning for moving a tab to another space. Herdr has no cross-space move,
// so a tab's terminals are parked and kept again in the target space.

// The spaces a tab or space can go to: every other space on the same machine,
// in order. Empty when the source is unknown or alone.
export function targets(spaces, sourceId) {
  const source = spaces.find((s) => s.id === sourceId);
  if (!source) return [];
  return spaces
    .filter((s) => s.id !== sourceId && (s.machine ?? null) === (source.machine ?? null))
    .map((s) => ({ id: s.id, name: s.name }));
}

// How to give parked terminals a pane again, in pane order: the first as a
// new tab, each of the rest to the right of the one before.
export function keepPlan(terminals) {
  return terminals.map((terminal, i) => ({ terminal, place: i === 0 ? "tab" : "right" }));
}
