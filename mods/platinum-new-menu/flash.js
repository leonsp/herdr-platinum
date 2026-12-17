// Mac OS 9 blinks a chosen menu item three times before the menu goes. A step
// is whether the row is lit. The row starts lit, goes dark, and ends lit.
export const BLINK_MS = 45;

export function flashSteps(count = 3) {
  return Array.from({ length: count * 2 }, (_, i) => i % 2 === 1);
}
