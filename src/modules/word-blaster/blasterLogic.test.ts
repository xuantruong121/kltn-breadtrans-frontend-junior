import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { blasterResultCopy } from "./blasterResult.ts";
import { STAKE_PACE_PERCENT, blockMarks, easeAngle, fillHint, firstLettersFit, fitsHint, hintLabel, stakePaceLine, blockHalfWidth, blockX, layoutBlocks, stackCards } from "./blasterLogic.ts";
import { aimTarget, clockOffset, fallProgress, gameProgress, gameTime, liveBlocks, localState, type ClientBlock } from "./blasterLogic.ts";

const block = (id: number, spawnAtMs: number, fallMs: number, kind: ClientBlock["kind"] = "copy", prompt = `w${id}`): ClientBlock => ({
  id,
  kind,
  prompt,
  spawnAtMs,
  fallMs,
  lane: 0.5,
});

describe("clock", () => {
  test("game time follows the server's clock", () => {
    const offset = clockOffset(10_500, 10_000);
    assert.equal(offset, 500);
    assert.equal(gameTime(12_000, offset, 9_000), 3_500);
  });
});

describe("blocks on screen", () => {
  const blocks = [block(1, 0, 4000), block(2, 2000, 4000), block(3, 9000, 4000)];
  test("fall progress runs from 0 to 1, null before the block appears", () => {
    assert.equal(fallProgress(blocks[0], 2000), 0.5);
    assert.equal(fallProgress(blocks[2], 1000), null);
    assert.equal(fallProgress(blocks[0], 9999), 1);
  });
  test("live blocks are the appeared, unbroken, unlanded ones", () => {
    assert.deepEqual(liveBlocks(blocks, { 2: 2500 }, 3000).map((b) => b.id), [1]);
    assert.deepEqual(liveBlocks(blocks, {}, 4500).map((b) => b.id), [2]);
  });
  test("progress counts the blocks that have appeared", () => {
    assert.equal(gameProgress(blocks, 2500), 2 / 3);
  });
});

describe("localState", () => {
  test("three landings lose; everything gone with a life left wins", () => {
    const three = [block(1, 0, 1000), block(2, 0, 2000), block(3, 0, 3000)];
    assert.deepEqual(localState(three, {}, 5000), { destroyed: 0, landed: 3, livesLeft: 0, over: true });
    assert.deepEqual(localState(three, { 1: 500, 2: 600 }, 5000), { destroyed: 2, landed: 1, livesLeft: 2, over: true });
    assert.equal(localState(three, {}, 1200).over, false, "a landing within the grace is not counted yet");
  });
});

describe("aimTarget", () => {
  const live = [
    block(1, 0, 8000, "copy", "negotiate"),
    block(2, 0, 5000, "missing", "r_n_wal"),
    block(3, 0, 6000, "en_to_vi", "budget"),
  ];
  test("aims at the word that fits what is typed", () => {
    assert.equal(aimTarget(live, "neg")?.id, 1);
    assert.equal(aimTarget(live, "ren")?.id, 2);
    assert.equal(aimTarget(live, "zzz")?.id, 2, "nothing fits: the block closest to landing");
  });
  test("with nothing typed, the block closest to landing", () => {
    assert.equal(aimTarget(live, "")?.id, 2);
    assert.equal(aimTarget([], "a"), null);
  });
});

describe("blasterResultCopy", () => {
  const base = { forfeit: false, destroyed: 18, landed: 2, stake: 50, bonusCapped: 0 };
  test("a win, a loss and leaving", () => {
    assert.deepEqual(blasterResultCopy({ ...base, outcome: "win", net: 50 }), {
      title: "Bạn thắng!",
      line: "Bắn vỡ 18 khối, chỉ để lọt 2.",
      banh: "+50",
      note: null,
      hardLine: null,
    });
    // The learner's hard flashcard words: a count, never the words (2026-11-26).
    assert.equal(
      blasterResultCopy({ ...base, outcome: "win", net: 50, hardWords: { hit: 3, total: 4 } }).hardLine,
      "Trúng 3/4 từ bạn hay quên.",
    );
    assert.equal(blasterResultCopy({ ...base, outcome: "lose", net: -50, hardWords: { hit: 0, total: 0 } }).hardLine, null);
    const lose = blasterResultCopy({ ...base, outcome: "lose", destroyed: 9, landed: 3, net: -50 });
    assert.equal(lose.title, "Hết mạng");
    assert.equal(lose.banh, "−50");
    assert.equal(blasterResultCopy({ ...base, outcome: "lose", forfeit: true, net: -50 }).title, "Đã thoát ván");
  });
  test("a win whose bonus met the daily cap says so", () => {
    const capped = blasterResultCopy({ ...base, outcome: "win", net: 0, bonusCapped: 50 });
    assert.equal(capped.banh, "±0");
    assert.match(capped.note ?? "", /đủ 300 Bánh Mì thưởng từ Đấu trường/);
  });
});

describe("letter hints (word-to-meaning mode)", () => {
  test("typed words must fit the hint's words", () => {
    assert.equal(fitsHint("___ ____", "đàm"), true);
    assert.equal(fitsHint("___ ____", "dam ph"), true);
    assert.equal(fitsHint("___ ____", "đàmm"), false);
    assert.equal(fitsHint("___ ____", "a b c"), false);
    assert.equal(fitsHint("___ ____", " "), false);
  });
  test("typed letters fill the underscores word by word", () => {
    const rows = fillHint("___ ____", "đàm ph");
    assert.deepEqual(rows.map((w) => w.map((c) => c.char).join("")), ["đàm", "ph__"]);
    assert.equal(rows[1][2].filled, false);
  });
  test("the cannon aims at the meaning block whose hint fits", () => {
    const live = [
      { ...block(1, 0, 5000, "en_to_vi", "rent"), hint: "__ __" },
      { ...block(2, 0, 9000, "en_to_vi", "negotiate"), hint: "___ ____" },
    ];
    assert.equal(aimTarget(live, "dam")?.id, 2, "three letters do not fit a two-letter word");
    assert.equal(aimTarget(live, "di t")?.id, 1, "both fit: the block closest to landing");
  });
});

describe("first-letter hints (meaning modes)", () => {
  test("fillHint shows given first letters until typed over", () => {
    const empty = fillHint("đ__ p___", "");
    assert.deepEqual(empty[0][0], { char: "đ", filled: false, given: true });
    assert.deepEqual(empty[0][1], { char: "_", filled: false, given: false });
    assert.deepEqual(empty[0][2], { char: "_", filled: false, given: false });
    assert.deepEqual(empty[1][0], { char: "p", filled: false, given: true });

    const partial = fillHint("đ__ p___", "dam ph");
    assert.deepEqual(
      partial[0],
      ["d", "a", "m"].map((char) => ({ char, filled: true, given: false })),
    );
    assert.deepEqual(partial[1], [
      { char: "p", filled: true, given: false },
      { char: "h", filled: true, given: false },
      { char: "_", filled: false, given: false },
      { char: "_", filled: false, given: false },
    ]);

    const legacy = fillHint("___ ____", "đàm ph");
    assert.equal(
      legacy.flat().filter((cell) => !cell.filled).every((cell) => !cell.given),
      true,
    );
  });

  test("hintLabel describes letter count and given first letters", () => {
    assert.equal(hintLabel("vi_to_en", "n________"), "Từ có 9 chữ cái, bắt đầu bằng n");
    assert.equal(hintLabel("en_to_vi", "đ__ p___"), "Nghĩa có 7 chữ cái, các từ bắt đầu bằng đ, p");
    assert.equal(hintLabel("en_to_vi", "___ ____"), "Nghĩa có 7 chữ cái");
  });

  test("firstLettersFit ignores Vietnamese marks and case, and accepts all-underscore hints", () => {
    assert.equal(firstLettersFit("đ__ p___", "d"), true);
    assert.equal(firstLettersFit("đ__ p___", "dam p"), true);
    assert.equal(firstLettersFit("đ__ p___", "đàm ph"), true);
    assert.equal(firstLettersFit("đ__ p___", "x"), false);
    assert.equal(firstLettersFit("đ__ p___", "dam x"), false);
    assert.equal(firstLettersFit("___ ____", "x"), true);
    assert.equal(firstLettersFit("n________", "N"), true);
  });

  test("aimTarget prefers matching first letters among blocks whose length fits (en_to_vi)", () => {
    const live = [
      { ...block(1, 0, 5000, "en_to_vi", "rent"), hint: "t__ n__" },
      { ...block(2, 0, 9000, "en_to_vi", "negotiate"), hint: "đ__ p___" },
    ];
    assert.equal(aimTarget(live, "dam")?.id, 2);
    assert.equal(aimTarget(live, "ten")?.id, 1);
  });

  test("aimTarget prefers matching first letters for vi_to_en", () => {
    const live = [
      { ...block(1, 0, 5000, "vi_to_en", "đàm phán"), hint: "n________" },
      { ...block(2, 0, 9000, "vi_to_en", "ngân sách"), hint: "b_____" },
    ];
    assert.equal(aimTarget(live, "bud")?.id, 2);
  });
});

describe("blockMarks", () => {
  const b = (id: number, spawnAtMs: number, fallMs: number): ClientBlock => ({ id, kind: "copy", prompt: "x", spawnAtMs, fallMs, lane: 0.5 });
  const blocks = [b(1, 0, 1000), b(2, 500, 1000), b(3, 1000, 1000)];
  test("each block keeps its own place: a red mark does not move when a later block breaks", () => {
    assert.equal(blockMarks(blocks, {}, 1500), "lpp");
    assert.equal(blockMarks(blocks, { 2: 1200 }, 1500), "lhp");
    assert.equal(blockMarks(blocks, { 2: 1200, 3: 1300 }, 1500), "lhh");
  });
  test("a landing counts only after the grace, like the server", () => {
    assert.equal(blockMarks(blocks, {}, 1000 + 400), "ppp");
    assert.equal(blockMarks(blocks, {}, 1000 + 401), "lpp");
  });
});

describe("easeAngle", () => {
  test("moves toward the target and settles on it", () => {
    const one = easeAngle(0, 40, 16);
    assert.ok(one > 0 && one < 40);
    let a = 0;
    for (let i = 0; i < 60; i += 1) a = easeAngle(a, 40, 16);
    assert.equal(a, 40);
    assert.equal(easeAngle(10, 10, 16), 10);
  });
});

describe("pace by stake (owner 2026-11-27)", () => {
  test("each stake says how fast its blocks fall", () => {
    assert.deepEqual(STAKE_PACE_PERCENT, { 20: 0, 50: 15, 100: 30 });
    assert.equal(stakePaceLine(20), "Mức 20: khối rơi ở tốc độ thường.");
    assert.equal(stakePaceLine(50), "Mức 50: khối rơi nhanh hơn 15%.");
    assert.equal(stakePaceLine(100), "Mức 100: khối rơi nhanh hơn 30%.");
  });

  test("an unknown stake is read as the plain speed", () => {
    assert.equal(stakePaceLine(70), "Mức 70: khối rơi ở tốc độ thường.");
  });
});

describe("a long word stays whole on a phone (owner 2026-12-02)", () => {
  const card = (prompt: string, lane: number) => ({ kind: "copy" as const, prompt, hint: null, lane });

  test("a card near an edge is moved inwards by half its own width", () => {
    const x = blockX(card("workforce", 0.95), 430, 72);
    assert.ok(x + blockHalfWidth(card("workforce", 0.95), 430) <= 430);
    assert.ok(x < 430 - 72);
    const left = blockX(card("responsibility", 0.02), 430, 72);
    assert.ok(left - blockHalfWidth(card("responsibility", 0.02), 430) >= 0);
  });

  test("a short word keeps its lane, and nothing leaves the middle on a narrow field", () => {
    assert.equal(blockX(card("go", 0.5), 430, 72), 215);
    assert.equal(blockX(card("go", 0.3), 1200, 120), 360);
    assert.equal(blockX(card("a".repeat(60), 0.9), 320, 200), 160);
  });

  test("half a card is never more than the card's own limit", () => {
    assert.ok(blockHalfWidth(card("a".repeat(80), 0.5), 430) <= 430 * 0.39 + 8);
  });
});

describe("cards do not cover one another (owner 2026-12-02)", () => {
  const card = (id: number, prompt: string, lane: number, spawnAtMs: number, fallMs = 10000) => ({ id, kind: "copy" as const, prompt, lane, spawnAtMs, fallMs, hint: null });
  const apart = (cards: ReturnType<typeof card>[], x: Map<number, number>, a: number, b: number, width: number) =>
    Math.abs(x.get(a)! - x.get(b)!) >= blockHalfWidth(cards[a - 1], width) + blockHalfWidth(cards[b - 1], width) - 0.5;

  test("two long words falling level in the same lane take separate columns", () => {
    const cards = [card(1, "overbooked", 0.3, 0), card(2, "requirement", 0.45, 200)];
    const x = layoutBlocks(cards, 430, 72, 300);
    assert.equal(x.get(1), blockHalfWidth(cards[0], 430));
    assert.ok(apart(cards, x, 1, 2, 430));
    assert.ok(x.get(2)! + blockHalfWidth(cards[1], 430) <= 430.5);
  });

  test("a faster card that would pass a slower one is kept beside it", () => {
    const cards = [card(1, "amendment", 0.5, 0, 20000), card(2, "workforce", 0.5, 3000, 5000)];
    assert.ok(apart(cards, layoutBlocks(cards, 430, 72, 300), 1, 2, 430));
  });

  test("a wide field keeps the lanes of cards far apart in height", () => {
    const cards = [card(1, "amendment", 0.5, 0), card(2, "workforce", 0.3, 5000)];
    const x = layoutBlocks(cards, 1200, 120, 500);
    assert.equal(x.get(1), 600);
    assert.equal(x.get(2), 360);
  });

  test("a phone puts a middle lane to one side, leaving room beside it", () => {
    const x = layoutBlocks([card(1, "amendment", 0.5, 0)], 430, 72, 300);
    assert.equal(x.get(1), 430 - blockHalfWidth(card(1, "amendment", 0.5, 0), 430));
  });

  test("a later card never moves an earlier one, and the answer is the same each time", () => {
    const first = [card(1, "overbooked", 0.3, 0), card(2, "requirement", 0.45, 200)];
    const more = [...first, card(3, "amendment", 0.4, 400)];
    const before = layoutBlocks(first, 430, 72, 300);
    const after = layoutBlocks([...more].reverse(), 430, 72, 300);
    assert.equal(after.get(1), before.get(1));
    assert.equal(after.get(2), before.get(2));
    assert.ok(after.get(3)! >= 0 && after.get(3)! <= 430);
  });
});

describe("cards that still meet are stacked, the urgent one in place (owner 2026-12-02)", () => {
  const item = (id: number, x: number, y: number, landsAt: number) => ({ id, x, y, half: 80, height: 56, landsAt });

  test("the card that lands later waits above the one it would cover", () => {
    const y = stackCards([item(1, 100, 300, 5000), item(2, 150, 320, 9000)], 60);
    assert.equal(y.get(1), 300);
    assert.equal(y.get(2), 234);
  });

  test("a push is carried on past the next card up", () => {
    const y = stackCards([item(1, 100, 300, 1), item(2, 100, 240, 2), item(3, 100, 310, 3)], 0);
    assert.equal(y.get(1), 300);
    assert.equal(y.get(2), 234);
    assert.equal(y.get(3), 168);
  });

  test("cards side by side are left alone, and nothing goes above the top", () => {
    const side = stackCards([item(1, 80, 300, 1), item(2, 300, 300, 2)], 60);
    assert.equal(side.get(2), 300);
    const high = stackCards([item(1, 100, 100, 1), item(2, 100, 100, 2)], 60);
    assert.equal(high.get(2), 88);
  });
});
