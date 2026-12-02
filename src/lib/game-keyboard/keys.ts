/**
 * The keyboard the typing games draw on touch screens (owner 2026-12-02: the
 * iOS keyboard and its two bars took half the screen, slid the page about and
 * would not always open). Every arena word is `a-z`, `'` and `-`; the Vietnamese
 * meanings are graded without their marks, so those keys are enough. Pure.
 */
export const LETTER_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

export type GameKey = { type: "char"; char: string } | { type: "space" } | { type: "backspace" } | { type: "enter" };

/** The box's text after one key. Enter changes nothing: the game sends it. */
export function applyKey(value: string, key: GameKey): string {
  if (key.type === "char") return value + key.char;
  if (key.type === "space") return !value || value.endsWith(" ") ? value : `${value} `;
  if (key.type === "backspace") return [...value.normalize("NFC")].slice(0, -1).join("");
  return value;
}
