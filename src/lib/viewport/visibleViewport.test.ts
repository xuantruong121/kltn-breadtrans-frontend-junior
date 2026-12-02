import { test } from "node:test";
import assert from "node:assert/strict";

import { keyboardOpen, visibleBox } from "./visibleViewport.ts";

test("the box follows the visible viewport, slid down by Safari or not", () => {
  assert.deepEqual(visibleBox({ offsetTop: 0, height: 739 }), { top: 0, height: 739 });
  assert.deepEqual(visibleBox({ offsetTop: 212.4, height: 452.6 }), { top: 212, height: 453 });
  assert.deepEqual(visibleBox({ offsetTop: -3, height: 500 }), { top: 0, height: 500 });
});

test("without a usable visual viewport the screen keeps its own size", () => {
  assert.equal(visibleBox(null), null);
  assert.equal(visibleBox(undefined), null);
  assert.equal(visibleBox({ offsetTop: 0, height: 0 }), null);
});

test("a keyboard is told apart from a toolbar", () => {
  assert.equal(keyboardOpen(739, 452), true);
  assert.equal(keyboardOpen(739, 664), false);
  assert.equal(keyboardOpen(739, 739), false);
});
