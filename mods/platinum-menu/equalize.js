// Equalize Panes: plan the layout.resize calls that give every pane in a tab an
// equal share. Idea from stefanoginella/herdr-powertools (pane-menu).
//
// The core's layout document uses ids local to its machine. Herdr's commands
// use qualified ids, so remote ids get the machine prefix.
//
// Each child of a split gets a weight equal to the number of panes under it.
// Returns [{ id, weight }] for the children that need changing. Throws if the
// tab's tree is unreadable or its panes differ from `panes` (qualified ids, in
// layout order).
export function equalizePlan(document, space, tab, panes) {
  const prefix = space.machine ? `${space.machine}/` : "";
  const local = (id) => id.slice(prefix.length);
  const root = document?.spaces
    ?.find((s) => s.id === local(space.id))
    ?.tabs?.find((t) => t.id === local(tab))?.root;
  const seen = new Set();
  const leaves = [];
  const plan = [];

  function count(node) {
    if (!node?.id || seen.has(node.id) || node.hidden) throw new Error("Unexpected split tree");
    seen.add(node.id);
    if (node.type === "block") {
      leaves.push(prefix + node.id);
      return 1;
    }
    if (!["row", "column"].includes(node.type) || !node.children?.length) {
      throw new Error("Unexpected split tree");
    }
    const weights = node.children.map(count);
    const total = weights.reduce((a, b) => a + b, 0);
    const current = node.children.map((c) => c.size?.weight ?? 1);
    const currentTotal = current.reduce((a, b) => a + b, 0);
    const balanced = node.children.every(
      (c, i) => c.size?.px == null && Math.abs(current[i] / currentTotal - weights[i] / total) < 1e-6,
    );
    if (!balanced) {
      node.children.forEach((c, i) => {
        if (c.size?.weight !== weights[i]) plan.push({ id: prefix + c.id, weight: weights[i] });
      });
    }
    return total;
  }

  count(root);
  if (leaves.length !== panes.length || leaves.some((id, i) => id !== panes[i])) {
    throw new Error("Panes changed");
  }
  return plan;
}
