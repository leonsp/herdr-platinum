// The agent state diamond: orange while working, blue when done, blinking
// red when the agent needs you. Idle agents have none.
// platinum-agents has an identical copy: a mod can't import from another.

export const BLINK_MS = 450;

export const COLORS = {
  working: "#ff9900",
  done: "#3366cc",
  blocked: "#cc0000",
};

// phase: the blink state, true for lit. Only blocked follows it.
export function diamond(status, phase = true) {
  const color = COLORS[status];
  if (!color) return null;
  return { color, visible: status === "blocked" ? phase : true };
}
