/**
 * The part of the screen that is really visible. On iOS the on-screen
 * keyboard does not resize the layout viewport, so a `fixed inset-0` screen
 * keeps its full height, half of it hidden behind the keyboard, and Safari
 * slides the page to reach the input (owner 2026-12-02, iPhone 15 Pro Max).
 * Pure: no React, no DOM.
 */
export type VisibleBox = { top: number; height: number };

export function visibleBox(visual: { offsetTop: number; height: number } | null | undefined): VisibleBox | null {
  if (!visual || visual.height <= 0) return null;
  return { top: Math.max(0, Math.round(visual.offsetTop)), height: Math.round(visual.height) };
}

/**
 * The visible box while the on-screen keyboard is up, else null. A browser
 * toolbar moves less than 150px; a page zoomed by hand is not a keyboard.
 */
export function keyboardBox(
  visual: { offsetTop: number; height: number; scale?: number } | null | undefined,
  windowHeight: number,
): VisibleBox | null {
  if ((visual?.scale ?? 1) > 1.01) return null;
  const box = visibleBox(visual);
  return box && windowHeight - box.height > 150 ? box : null;
}
