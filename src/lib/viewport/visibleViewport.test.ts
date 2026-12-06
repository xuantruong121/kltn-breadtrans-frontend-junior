import { test } from "node:test";
import assert from "node:assert/strict";

import { keyboardBox, visibleBox } from "./visibleViewport.ts";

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

test("the keyboard is up when it takes a large part of the window", () => {
  assert.deepEqual(keyboardBox({ offsetTop: 90, height: 430, scale: 1 }, 844), { top: 90, height: 430 });
  // A browser toolbar showing or hiding is not a keyboard.
  assert.equal(keyboardBox({ offsetTop: 0, height: 750, scale: 1 }, 844), null);
  // Nor is a page the reader zoomed in by hand.
  assert.equal(keyboardBox({ offsetTop: 0, height: 422, scale: 2 }, 844), null);
  assert.equal(keyboardBox(null, 844), null);
});
