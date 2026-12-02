import { test } from "node:test";
import assert from "node:assert/strict";

import { applyKey, LETTER_ROWS } from "./keys.ts";

test("the rows hold every English letter once", () => {
  const letters = LETTER_ROWS.join("").split("").sort().join("");
  assert.equal(letters, "abcdefghijklmnopqrstuvwxyz");
});

test("letters and marks are added at the end", () => {
  assert.equal(applyKey("", { type: "char", char: "o" }), "o");
  assert.equal(applyKey("o", { type: "char", char: "'" }), "o'");
  assert.equal(applyKey("check", { type: "char", char: "-" }), "check-");
});

test("a space never starts the text and never doubles", () => {
  assert.equal(applyKey("", { type: "space" }), "");
  assert.equal(applyKey("dam", { type: "space" }), "dam ");
  assert.equal(applyKey("dam ", { type: "space" }), "dam ");
});

test("delete takes one letter as the learner sees it", () => {
  assert.equal(applyKey("abc", { type: "backspace" }), "ab");
  assert.equal(applyKey("đà".normalize("NFD"), { type: "backspace" }), "đ");
  assert.equal(applyKey("", { type: "backspace" }), "");
});

test("enter leaves the text for the game to send", () => {
  assert.equal(applyKey("word", { type: "enter" }), "word");
});
