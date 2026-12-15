import assert from "node:assert/strict";
import test from "node:test";

import {
  attemptForSubmission,
  isAttemptInProgress,
  parsePendingAttempt,
  runWhileGrading,
} from "./writingAttemptLogic.ts";

let n = 0;
const newId = () => `id-${++n}`;

test("the same text reuses its attempt id, so a retry gets the stored grade", () => {
  const first = attemptForSubmission(null, "  My answer. ", newId);
  const retry = attemptForSubmission(first, "My answer.", newId);
  assert.equal(retry.id, first.id);
  assert.equal(first.text, "My answer.");
});

test("edited text starts a new attempt", () => {
  const first = attemptForSubmission(null, "My answer.", newId);
  const edited = attemptForSubmission(first, "My better answer.", newId);
  assert.notEqual(edited.id, first.id);
});

test("stored attempts survive a refresh and bad storage is ignored", () => {
  const stored = JSON.stringify({ text: "My answer.", id: "abc" });
  assert.deepEqual(parsePendingAttempt(stored), { text: "My answer.", id: "abc" });
  assert.equal(parsePendingAttempt("not json"), null);
  assert.equal(parsePendingAttempt(JSON.stringify({ text: "x" })), null);
  assert.equal(parsePendingAttempt(null), null);
});

const inProgress = () => ({ response: { status: 409, data: { statusCode: 409, error: "ATTEMPT_IN_PROGRESS", message: "Bài này đang được chấm, hãy chờ giây lát" } } });
const otherConflict = () => ({ response: { status: 409, data: { message: "Lần nộp bài này đang được xử lý hoặc không hợp lệ" } } });

test("only the 409 with the in-progress code means wait", () => {
  assert.equal(isAttemptInProgress(inProgress()), true);
  assert.equal(isAttemptInProgress(otherConflict()), false);
  assert.equal(isAttemptInProgress({ response: { status: 429, data: { error: "ATTEMPT_IN_PROGRESS" } } }), false);
  assert.equal(isAttemptInProgress(new Error("Network Error")), false);
  assert.equal(isAttemptInProgress(null), false);
});

test("asks again while the same attempt is being graded, then returns its result", async () => {
  const sleeps: number[] = [];
  let calls = 0;
  const result = await runWhileGrading(
    async () => {
      calls += 1;
      if (calls < 3) throw inProgress();
      return "graded";
    },
    { delayMs: 3000, maxWaitMs: 90000, sleep: async (ms) => void sleeps.push(ms) },
  );
  assert.equal(result, "graded");
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [3000, 3000]);
});

test("gives up with the last error once the wait is used up", async () => {
  let calls = 0;
  await assert.rejects(
    runWhileGrading(
      async () => {
        calls += 1;
        throw inProgress();
      },
      { delayMs: 3000, maxWaitMs: 9000, sleep: async () => {} },
    ),
    (error) => isAttemptInProgress(error),
  );
  // 0 s, 3 s, 6 s and 9 s of waiting: four tries, then it stops.
  assert.equal(calls, 4);
});

test("any other error is thrown at once, with no waiting", async () => {
  let calls = 0;
  const sleeps: number[] = [];
  for (const failure of [otherConflict(), { response: { status: 503 } }, new Error("x")]) {
    calls = 0;
    await assert.rejects(
      runWhileGrading(
        async () => {
          calls += 1;
          throw failure;
        },
        { delayMs: 3000, maxWaitMs: 90000, sleep: async (ms) => void sleeps.push(ms) },
      ),
    );
    assert.equal(calls, 1);
  }
  assert.deepEqual(sleeps, []);
});
