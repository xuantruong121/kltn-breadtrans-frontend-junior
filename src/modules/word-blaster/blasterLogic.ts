/**
 * Pháo Bánh Mì in the browser: where each block is, which one the cannon aims
 * at, and the lives as the server will count them. The server decides; this
 * only draws it smoothly between replies. Pure: no React, no I/O.
 */
export type ClientBlock = {
  id: number;
  kind: "copy" | "missing" | "vi_to_en" | "en_to_vi";
  prompt: string;
  spawnAtMs: number;
  fallMs: number;
  lane: number;
  hint?: string | null;
  /** One of the learner's hard flashcard words; the card says so. */
  oftenForgotten?: boolean;
};

/** Same as the server: a shot this long after landing still counts. */
export const LANDING_GRACE_MS = 400;
export const LIVES = 3;

/** The four modes, as the lobby offers them (owner 2026-11-08: one per game). */
export const MODES: { id: ClientBlock["kind"]; name: string; line: string; sample: string }[] = [
  { id: "copy", name: "Gõ lại từ", line: "Khối hiện từ tiếng Anh, gõ lại đúng chính tả.", sample: "negotiate" },
  { id: "missing", name: "Điền chữ thiếu", line: "Từ bị ẩn vài chữ cái, gõ cả từ.", sample: "neg_ti_te" },
  { id: "vi_to_en", name: "Nghĩa → từ", line: "Khối hiện nghĩa tiếng Việt, gõ từ tiếng Anh theo số gạch chân và chữ cái đầu.", sample: "đàm phán / n________" },
  { id: "en_to_vi", name: "Từ → nghĩa", line: "Khối hiện từ tiếng Anh, gõ nghĩa theo số gạch chân và chữ cái đầu mỗi từ.", sample: "negotiate / đ__ p___" },
];

export const KIND_LABEL: Record<ClientBlock["kind"], string> = {
  copy: "Gõ lại từ",
  missing: "Điền chữ thiếu",
  vi_to_en: "Gõ từ tiếng Anh",
  en_to_vi: "Gõ nghĩa tiếng Việt",
};

/** Server time minus browser time, measured when a reply arrives. */
export function clockOffset(serverNow: number, browserNow: number): number {
  return serverNow - browserNow;
}

/** Milliseconds since the game started, by the server's clock. */
export function gameTime(browserNow: number, offset: number, startedAt: number): number {
  return browserNow + offset - startedAt;
}

export const landsAt = (b: Pick<ClientBlock, "spawnAtMs" | "fallMs">) => b.spawnAtMs + b.fallMs;

/** How far a block has fallen: 0 at the top, 1 on the cannon line; null before it appears. */
export function fallProgress(b: ClientBlock, t: number): number | null {
  if (t < b.spawnAtMs) return null;
  return Math.min(1, (t - b.spawnAtMs) / b.fallMs);
}

/** Blocks to draw: appeared, not broken, not landed. */
export function liveBlocks(blocks: ClientBlock[], hits: Record<number, number>, t: number): ClientBlock[] {
  return blocks.filter((b) => hits[b.id] === undefined && t >= b.spawnAtMs && t <= landsAt(b));
}

/** Lives and progress as the server counts them (a landing costs a life). */
export function localState(blocks: ClientBlock[], hits: Record<number, number>, t: number) {
  const events = blocks
    .map((b) =>
      hits[b.id] !== undefined ? { at: hits[b.id], hit: true } : t > landsAt(b) + LANDING_GRACE_MS ? { at: landsAt(b), hit: false } : null,
    )
    .filter((e): e is { at: number; hit: boolean } => e !== null)
    .sort((a, b) => a.at - b.at);
  let destroyed = 0;
  let landed = 0;
  for (const e of events) {
    if (e.hit) destroyed += 1;
    else landed += 1;
    if (landed >= LIVES) return { destroyed, landed, livesLeft: 0, over: true };
  }
  return { destroyed, landed, livesLeft: LIVES - landed, over: destroyed + landed === blocks.length };
}

/** Does the typed text fit a prompt with "_" gaps so far ("neg_t" fits "neg"→"nego")? */
function fitsPattern(prompt: string, typed: string): boolean {
  if (typed.length > prompt.length) return false;
  for (let i = 0; i < typed.length; i += 1) {
    const p = prompt[i].toLowerCase();
    if (p !== "_" && p !== typed[i]) return false;
  }
  return true;
}

/** The hint's words as letter counts: "___ ____" → [3, 4]. */
function hintWords(hint: string): number[] {
  return hint.split(" ").filter(Boolean).map((w) => w.length);
}

function typedWords(typed: string): string[] {
  return typed.normalize("NFC").trim().split(/\s+/).filter(Boolean);
}

/** Could the typed text be this meaning: no more words, none longer than the hint's? */
export function fitsHint(hint: string, typed: string): boolean {
  const want = hintWords(hint);
  const have = typedWords(typed);
  if (have.length === 0 || have.length > want.length) return false;
  return have.every((w, i) => [...w].length <= want[i]);
}

/** The hint's words as written: "đ__ p___" → ["đ__", "p___"]. */
function hintWordList(hint: string): string[] {
  return hint.split(" ").filter(Boolean);
}

/** A letter without its Vietnamese marks, lower case, "đ" as "d": how the server reads an answer. */
function plainLetter(c: string): string {
  return c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
}

/**
 * The hint with the typed letters in place, word by word, for the block the
 * cannon aims at: "dam ph" over "___ ____" → d a m · p h _ _. A letter the
 * hint gives (the first of each word, owner 2026-11-29) shows as `given`
 * until the typed letter takes its place; the old all-"_" hints give none.
 */
export function fillHint(hint: string, typed: string): { char: string; filled: boolean; given: boolean }[][] {
  const have = typedWords(typed);
  return hintWordList(hint).map((word, i) => {
    const letters = [...(have[i] ?? "")];
    return [...word].map((shown, j) => {
      if (letters[j]) return { char: letters[j], filled: true, given: false };
      if (shown !== "_") return { char: shown, filled: false, given: true };
      return { char: "_", filled: false, given: false };
    });
  });
}

/** What a screen reader says of a hint: "Từ có 9 chữ cái, bắt đầu bằng n". */
export function hintLabel(kind: ClientBlock["kind"], hint: string): string {
  const words = hintWordList(hint);
  const count = hint.replace(/ /g, "").length;
  const subject = kind === "en_to_vi" ? "Nghĩa" : "Từ";
  const firsts = words.map((w) => [...w][0]).filter((c): c is string => Boolean(c) && c !== "_");
  if (firsts.length === 0) return `${subject} có ${count} chữ cái`;
  return words.length === 1
    ? `${subject} có ${count} chữ cái, bắt đầu bằng ${firsts[0]}`
    : `${subject} có ${count} chữ cái, các từ bắt đầu bằng ${firsts.join(", ")}`;
}

/**
 * Do the first letters typed so far match the letters the hint gives? Marks and
 * case are ignored, "đ" counts as "d". True when the hint gives none (the old
 * all-"_" form), so it only ever prefers a block, never refuses a letter.
 */
export function firstLettersFit(hint: string, typed: string): boolean {
  const want = hintWordList(hint);
  return typedWords(typed).every((word, i) => {
    const given = [...(want[i] ?? "")][0];
    return !given || given === "_" || plainLetter(given) === plainLetter([...word][0] ?? "");
  });
}

/**
 * The block the cannon points at: for "copy" and "missing" blocks the one
 * whose word fits what is typed so far, for a meaning the one whose hint the
 * typed words fit; otherwise the block closest to the cannon line. The
 * answers themselves stay on the server.
 */
export function aimTarget(live: ClientBlock[], typed: string): ClientBlock | null {
  if (live.length === 0) return null;
  const text = typed.trim().toLowerCase();
  const byLanding = [...live].sort((a, b) => landsAt(a) - landsAt(b));
  if (text) {
    const fits = byLanding.filter(
      (b) =>
        (b.kind === "copy" && b.prompt.toLowerCase().startsWith(text)) ||
        (b.kind === "missing" && fitsPattern(b.prompt, text)) ||
        ((b.kind === "en_to_vi" || b.kind === "vi_to_en") && Boolean(b.hint) && fitsHint(b.hint!, typed)),
    );
    // Of the blocks that fit, the one whose given first letters match comes first.
    const fit = fits.find((b) => !b.hint || firstLettersFit(b.hint, typed)) ?? fits[0];
    if (fit) return fit;
  }
  return byLanding[0];
}

/** How far into the game, 0 to 1, by blocks that have appeared: drives the dusk and the speed-up notes. */
export function gameProgress(blocks: ClientBlock[], t: number): number {
  if (blocks.length === 0) return 0;
  return blocks.filter((b) => b.spawnAtMs <= t).length / blocks.length;
}

/**
 * The progress bar, one letter per block in the order they appear: "h" broken,
 * "l" landed (past the grace, as the server counts it), "p" still to come.
 * A block keeps its place, so a red mark never moves (owner 2026-11-08: two
 * red marks showed while a count-based bar shifted its red one along).
 */
export function blockMarks(blocks: ClientBlock[], hits: Record<number, number>, t: number): string {
  return [...blocks]
    .sort((a, b) => a.spawnAtMs - b.spawnAtMs || a.id - b.id)
    .map((b) => (hits[b.id] !== undefined ? "h" : t > landsAt(b) + LANDING_GRACE_MS ? "l" : "p"))
    .join("");
}

/** Turns the cannon toward `target` (degrees) a little each frame: about 90 % of the way in 100 ms. */
export function easeAngle(shown: number, target: number, dtMs: number): number {
  const next = shown + (target - shown) * (1 - Math.exp(-Math.max(0, dtMs) / 45));
  return Math.abs(target - next) < 0.05 ? target : next;
}

/**
 * How much faster the blocks fall at each stake, in percent (owner 2026-11-27).
 * The server decides the real speed (BLASTER_PACE in word-blaster.logic.ts: 1,
 * 1.15, 1.3); this only tells the learner before the game starts.
 */
export const STAKE_PACE_PERCENT: Record<number, number> = { 20: 0, 50: 15, 100: 30 };

export function stakePaceLine(stake: number): string {
  const percent = STAKE_PACE_PERCENT[stake] ?? 0;
  return percent > 0
    ? `Mức ${stake}: khối rơi nhanh hơn ${percent}%.`
    : `Mức ${stake}: khối rơi ở tốc độ thường.`;
}

/**
 * About half a card's width in pixels: the monospace word, or the underscores
 * of the two meaning modes, plus its padding, never above the card's own limit
 * of 78% of the field. Used to keep a long word wholly on a phone screen.
 */
export function blockHalfWidth(block: Pick<ClientBlock, "kind" | "prompt" | "hint">, fieldWidth: number): number {
  const spelled = block.kind === "copy" || block.kind === "missing";
  const chars = spelled ? block.prompt.length : Math.max(block.hint?.length ?? 0, Math.round(block.prompt.length * 0.75));
  const width = chars * (spelled ? 13 : 15) + 36;
  return Math.min(width, fieldWidth * 0.78) / 2 + 8;
}

/** The card's centre: its lane, moved inwards far enough to be seen whole. */
export function blockX(block: Pick<ClientBlock, "kind" | "prompt" | "hint" | "lane">, fieldWidth: number, edge: number): number {
  const margin = Math.min(fieldWidth / 2, Math.max(edge, blockHalfWidth(block, fieldWidth)));
  return Math.min(Math.max(block.lane * fieldWidth, margin), fieldWidth - margin);
}

/** About a card's height: one line for a spelled word, prompt plus underscores for the meaning modes. */
export function cardHeight(b: Pick<ClientBlock, "kind" | "oftenForgotten">): number {
  return (b.kind === "copy" || b.kind === "missing" ? 56 : 84) + (b.oftenForgotten ? 18 : 0);
}

/** Whether two falling cards are ever within a card's height of each other while both are in the air. */
function everLevel(a: ClientBlock, b: ClientBlock, span: number): boolean {
  const from = Math.max(a.spawnAtMs, b.spawnAtMs);
  const to = Math.min(landsAt(a), landsAt(b));
  if (from > to) return false;
  // Both fall at a steady speed, so the gap between them changes linearly.
  const gap = (t: number) => ((t - a.spawnAtMs) / a.fallMs - (t - b.spawnAtMs) / b.fallMs) * span;
  const start = gap(from);
  const end = gap(to);
  const closest = start * end <= 0 ? 0 : Math.min(Math.abs(start), Math.abs(end));
  return closest < (cardHeight(a) + cardHeight(b)) / 2 + 6;
}

/**
 * Where each card falls (owner 2026-12-02: cards covered one another on a
 * phone). A phone has room for two cards side by side and no more, so there a
 * card takes the left or the right side its lane is on; wider fields keep the
 * lane. A card that would pass level with an earlier one it overlaps takes the
 * nearest free column, and when there is none, the column that overlaps least. Decided once from the whole
 * schedule in order of appearance, so a card never moves sideways as it falls
 * and a later card never moves an earlier one. `span` is the fall in pixels.
 */
export function layoutBlocks(blocks: ClientBlock[], fieldWidth: number, edge: number, span: number): Map<number, number> {
  const placed: { block: ClientBlock; x: number; half: number }[] = [];
  const columns = new Map<number, number>();
  for (const block of [...blocks].sort((a, b) => a.spawnAtMs - b.spawnAtMs || a.id - b.id)) {
    const half = blockHalfWidth(block, fieldWidth);
    const low = Math.min(half, fieldWidth / 2);
    const clamp = (x: number) => Math.min(Math.max(x, low), fieldWidth - low);
    // Off the middle on a phone: a card there leaves no room on either side.
    const preferred = fieldWidth < 600 ? clamp(block.lane < 0.5 ? 0 : fieldWidth) : blockX(block, fieldWidth, edge);
    const near = placed.filter((other) => everLevel(block, other.block, span));
    const room = (x: number) => Math.min(Infinity, ...near.map((other) => Math.abs(x - other.x) - (half + other.half)));
    const options = [preferred, clamp(0), clamp(fieldWidth), ...near.flatMap((o) => [clamp(o.x - o.half - half), clamp(o.x + o.half + half)])];
    const free = options.filter((x) => room(x) >= -0.5).sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    const x = free[0] ?? options.reduce((best, next) => (room(next) > room(best) ? next : best), preferred);
    placed.push({ block, x, half });
    columns.set(block.id, x);
  }
  return columns;
}

export type StackItem = { id: number; x: number; y: number; half: number; height: number; landsAt: number };

/**
 * The heights drawn in one frame. Columns cannot part every pair: a faster card
 * catches a slower one, and a phone has two columns for more cards than that.
 * The card that lands first stays exactly where it is, since it is the urgent
 * one; a card that would cover it waits just above until it is gone. Nothing is
 * pushed above `minTop` (the HUD). Only the drawing: the server times landings.
 */
export function stackCards(items: StackItem[], minTop: number): Map<number, number> {
  const placed: StackItem[] = [];
  const heights = new Map<number, number>();
  for (const item of [...items].sort((a, b) => a.landsAt - b.landsAt || a.id - b.id)) {
    let y = item.y;
    // Lowest first, so a push above one card is checked against the next one up.
    for (const other of [...placed].sort((a, b) => b.y - a.y)) {
      // The gap covers the cards' sway and the height being an estimate.
      const clear = (item.height + other.height) / 2 + 10;
      if (Math.abs(item.x - other.x) < item.half + other.half && Math.abs(y - other.y) < clear) y = other.y - clear;
    }
    y = Math.max(y, Math.min(item.y, minTop + item.height / 2));
    placed.push({ ...item, y });
    heights.set(item.id, y);
  }
  return heights;
}
