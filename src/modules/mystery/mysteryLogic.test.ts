import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  answerFeedback,
  audioUrl,
  documentGroups,
  introSeenKey,
  isTappable,
  PICK_LIMIT,
  rapportLabel,
  speakerName,
  speakerVoice,
  stageBeat,
  starsText,
  togglePick,
} from "./mysteryLogic.ts";

describe("togglePick", () => {
  test("adds, removes, and keeps only the last two", () => {
    assert.deepEqual(togglePick([], "a"), ["a"]);
    assert.deepEqual(togglePick(["a"], "b"), ["a", "b"]);
    assert.deepEqual(togglePick(["a", "b"], "a"), ["b"]);
    assert.deepEqual(togglePick(["a", "b"], "c"), ["b", "c"]);
    assert.equal(PICK_LIMIT, 2);
  });
  test("never mutates its input", () => {
    const before = ["a", "b"];
    togglePick(before, "c");
    assert.deepEqual(before, ["a", "b"]);
  });
});

describe("speakers", () => {
  test("every speaker has a Vietnamese-readable name and its own voice", () => {
    const speakers = ["hana", "ben", "cora", "victor", "narrator"] as const;
    const voices = speakers.map((s) => JSON.stringify(speakerVoice(s)));
    assert.equal(new Set(voices).size, speakers.length);
    assert.equal(speakerName("hana"), "Bà Hana");
    assert.equal(speakerName("narrator"), "Thám tử");
  });
  test("audio files are named by case and line", () => {
    assert.equal(audioUrl("case-01", "counter-1"), "/story/case-01/counter-1.mp3");
  });
});

describe("documentGroups", () => {
  test("splits a reading step into its papers by id prefix, keeping order", () => {
    const groups = documentGroups([
      { id: "l1", label: "Dear Ben," },
      { id: "l2", label: "Thanks." },
      { id: "r1", label: "Receipt" },
    ]);
    assert.deepEqual(
      groups.map((g) => [g.key, g.items.map((i) => i.id)]),
      [
        ["l", ["l1", "l2"]],
        ["r", ["r1"]],
      ]
    );
    assert.equal(groups[0].title, "Lá thư");
    assert.equal(groups[1].title, "Biên lai");
  });
  test("ids without a pattern fall into one paper", () => {
    const groups = documentGroups([{ id: "x", label: "A" }]);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].title, "Tài liệu");
  });
});

describe("isTappable", () => {
  test("only an item named by the open question can be tapped", () => {
    const q = { id: "q", prompt: "p", options: [{ id: "l1", text: "x" }, { id: "l2", text: "y" }] };
    assert.equal(isTappable(q, "l1"), true);
    assert.equal(isTappable(q, "r1"), false);
    assert.equal(isTappable(null, "l1"), false);
  });
});

describe("answerFeedback", () => {
  test("a right answer is good news; a wrong one tells the learner to try again", () => {
    assert.deepEqual(answerFeedback({ correct: true, stepDone: false, newClueCount: 0 }), { tone: "ok", text: "Chính xác." });
    assert.equal(answerFeedback({ correct: true, stepDone: false, newClueCount: 1 }).text, "Chính xác. Bạn có thêm 1 manh mối.");
    assert.deepEqual(answerFeedback({ correct: false, stepDone: false, newClueCount: 0 }), {
      tone: "bad",
      text: "Chưa đúng. Thử lại nhé.",
    });
  });
  test("two clues at once are counted", () => {
    assert.equal(answerFeedback({ correct: true, stepDone: true, newClueCount: 2 }).text, "Chính xác. Bạn có thêm 2 manh mối.");
  });
});

describe("rapportLabel", () => {
  test("turns a number into how the suspect feels", () => {
    assert.equal(rapportLabel(undefined), "Chưa quen");
    assert.equal(rapportLabel(-1), "Dè chừng");
    assert.equal(rapportLabel(0), "Chưa quen");
    assert.equal(rapportLabel(1), "Đã cởi mở");
    assert.equal(rapportLabel(2), "Tin tưởng");
    assert.equal(rapportLabel(5), "Tin tưởng");
  });
});

describe("starsText", () => {
  test("says how many stars", () => {
    assert.equal(starsText(3), "3 sao");
    assert.equal(starsText(null), "Chưa có sao");
  });
});

describe("stageBeat", () => {
  test("a step is told in order: lines, then the question", () => {
    assert.equal(stageBeat({ lines: 2, seen: 0 }), "line");
    assert.equal(stageBeat({ lines: 2, seen: 1 }), "line");
    assert.equal(stageBeat({ lines: 2, seen: 2 }), "question");
    assert.equal(stageBeat({ lines: 0, seen: 0 }), "question");
  });
});

describe("introSeenKey", () => {
  test("one key per learner and case", () => {
    assert.equal(introSeenKey(7, "case-01"), "mystery:intro:7:case-01");
    assert.notEqual(introSeenKey(7, "case-01"), introSeenKey(8, "case-01"));
  });
});
