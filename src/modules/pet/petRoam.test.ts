import test from "node:test";
import assert from "node:assert/strict";
import {
  nextRoamStep,
  ROAM_MAX_OFFSET_PX,
  ROAM_MIN_STEP_PX,
  ROAM_REST_MAX_MS,
  ROAM_REST_MIN_MS,
  ROAM_SPEED_PX_S,
  roamLimit,
  bubbleCloseDelay,
  BUBBLE_PHONE_CLOSE_MS,
  BUBBLE_STAGE_CLOSE_MS,
} from "./petRoam.ts";

/** A random source that returns the given numbers in turn. */
const rolls = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test("the pet never walks so far that its speech bubble leaves the screen", () => {
  // The info panel (352 px) is the widest thing that hangs left; 8 px margin, 32 px from the right edge.
  assert.equal(roamLimit(768), 768 - 32 - 352 - 8);
  assert.equal(roamLimit(1440), ROAM_MAX_OFFSET_PX);
  assert.equal(roamLimit(1920), ROAM_MAX_OFFSET_PX);
  assert.equal(roamLimit(300), 0);
});

test("a step ends inside the allowed range", () => {
  for (const vw of [768, 1024, 1440, 1920]) {
    const limit = roamLimit(vw);
    for (let r = 0; r <= 1; r += 0.05) {
      for (const from of [0, limit / 2, limit]) {
        const step = nextRoamStep(rolls(r, 0.5), vw, from);
        assert.ok(step.offset >= 0 && step.offset <= limit, `vw ${vw} r ${r} from ${from} -> ${step.offset}`);
      }
    }
  }
});

test("the walk takes as long as the distance needs at a fixed speed", () => {
  const step = nextRoamStep(rolls(1, 0.5), 1440, 0);
  assert.equal(step.offset, roamLimit(1440));
  assert.equal(step.durationMs, Math.round((step.offset / ROAM_SPEED_PX_S) * 1000));
});

test("a step is never too small to see, even when the roll lands where the pet already is", () => {
  const limit = roamLimit(1440);
  const here = 200;
  const step = nextRoamStep(rolls(here / limit, 0.5), 1440, here);
  assert.ok(Math.abs(step.offset - here) >= ROAM_MIN_STEP_PX);
  // At the far end it turns back instead of pushing past the limit.
  const atEnd = nextRoamStep(rolls(1, 0.5), 1440, limit);
  assert.ok(atEnd.offset <= limit && Math.abs(atEnd.offset - limit) >= ROAM_MIN_STEP_PX);
  const atHome = nextRoamStep(rolls(0, 0.5), 1440, 0);
  assert.ok(atHome.offset >= ROAM_MIN_STEP_PX);
});

test("the pet rests between walks for a few seconds, not a fixed beat", () => {
  assert.equal(nextRoamStep(rolls(0.5, 0), 1440, 0).restMs, ROAM_REST_MIN_MS);
  assert.equal(nextRoamStep(rolls(0.5, 1), 1440, 0).restMs, ROAM_REST_MAX_MS);
  assert.ok(ROAM_REST_MIN_MS >= 6000 && ROAM_REST_MAX_MS <= 14000);
});

test("a screen too narrow to roam keeps the pet at home", () => {
  const step = nextRoamStep(rolls(0.7, 0.5), 300, 0);
  assert.equal(step.offset, 0);
  assert.equal(step.durationMs, 0);
});

test("a bubble that stops the walking closes itself, so the pet is not frozen by one nobody closed", () => {
  // Phone: always closes.
  assert.equal(bubbleCloseDelay({ wide: false, stage: false }), BUBBLE_PHONE_CLOSE_MS);
  assert.equal(bubbleCloseDelay({ wide: false, stage: true }), BUBBLE_PHONE_CLOSE_MS);
  // Wide screen on the dashboard, where the pet walks: closes after a reading time.
  assert.equal(bubbleCloseDelay({ wide: true, stage: true }), BUBBLE_STAGE_CLOSE_MS);
  assert.ok(BUBBLE_STAGE_CLOSE_MS >= 10_000 && BUBBLE_STAGE_CLOSE_MS <= 20_000);
  // Wide screen elsewhere, where the pet stays put: the bubble stays until closed.
  assert.equal(bubbleCloseDelay({ wide: true, stage: false }), null);
});
