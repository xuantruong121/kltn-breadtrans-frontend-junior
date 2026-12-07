import assert from "node:assert/strict";
import test from "node:test";

import {
  QUEST_MIN_PERCENT,
  quizQuestNote,
  speakingQuestNote,
  writingQuestPercent,
} from "./questThreshold.ts";

test("Q01 the bar is 50 percent, the same as the Backend", () => {
  assert.equal(QUEST_MIN_PERCENT, 50);
});

test("Q02 Listening, Reading and Writing: a note under 50, none from 50", () => {
  assert.match(quizQuestNote(49) ?? "", /chưa đạt 50%/);
  assert.match(quizQuestNote(0) ?? "", /chưa tính vào nhiệm vụ/);
  assert.equal(quizQuestNote(50), null);
  assert.equal(quizQuestNote(100), null);
});

test("Q03 an unknown score says nothing", () => {
  for (const unknown of [null, undefined, Number.NaN])
    assert.equal(quizQuestNote(unknown), null);
  for (const unknown of [null, undefined, Number.NaN])
    assert.equal(speakingQuestNote(unknown), null);
});

test("Q04 Speaking: 5/10 counts, 4.9 does not, an older percent is read as a percent", () => {
  assert.equal(speakingQuestNote(5), null);
  assert.match(speakingQuestNote(4.9) ?? "", /chưa đạt 5\/10/);
  assert.match(speakingQuestNote(0.1) ?? "", /chưa tính vào nhiệm vụ/);
  assert.equal(speakingQuestNote(50), null);
  assert.match(speakingQuestNote(49) ?? "", /chưa đạt 5\/10/);
});

test("Q05 Writing: a picture and a single task by their own grade", () => {
  assert.equal(
    writingQuestPercent({ score: 4, maxScore: 10, isPicture: true }),
    40,
  );
  assert.equal(
    writingQuestPercent({ score: 7, maxScore: 10, isPicture: false, exercise: null }),
    70,
  );
  assert.equal(
    writingQuestPercent({
      score: 7,
      maxScore: 10,
      isPicture: false,
      exercise: { total: 1, complete: true, percent: 70 },
    }),
    70,
  );
});

test("Q06 Writing: a multi-task exercise counts only when complete, by the exercise percent", () => {
  const exercise = (complete: boolean, percent: number | null) => ({
    total: 3,
    complete,
    percent,
  });
  assert.equal(
    writingQuestPercent({ score: 2, maxScore: 10, isPicture: false, exercise: exercise(false, null) }),
    null,
  );
  assert.equal(
    writingQuestPercent({ score: 2, maxScore: 10, isPicture: false, exercise: exercise(true, 63) }),
    63,
  );
});

test("Q07 Writing: no usable score is unknown", () => {
  assert.equal(writingQuestPercent({ score: null, maxScore: 10, isPicture: true }), null);
  assert.equal(writingQuestPercent({ score: 5, maxScore: 0, isPicture: true }), null);
  assert.equal(writingQuestPercent({ score: 5, maxScore: undefined, isPicture: true }), null);
});
