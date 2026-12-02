/**
 * The part of the screen that is really visible. On iOS the on-screen
 * keyboard does not resize the layout viewport, so a `fixed inset-0` screen
 * keeps its full height, half of it hidden behind the keyboard, and Safari
 * slides the page to reach the input (owner 2026-12-02, iPhone 15 Pro Max).
 * Pure: no React, no DOM.
 */
export type VisibleBox = { top: number; height: number };

/** A keyboard takes much more than a toolbar sliding away. */
const KEYBOARD_MIN = 150;

export function visibleBox(visual: { offsetTop: number; height: number } | null | undefined): VisibleBox | null {
  if (!visual || visual.height <= 0) return null;
  return { top: Math.max(0, Math.round(visual.offsetTop)), height: Math.round(visual.height) };
}

/** Whether the on-screen keyboard is up, from the two viewport heights. */
export function keyboardOpen(layoutHeight: number, visualHeight: number): boolean {
  return layoutHeight - visualHeight > KEYBOARD_MIN;
}
