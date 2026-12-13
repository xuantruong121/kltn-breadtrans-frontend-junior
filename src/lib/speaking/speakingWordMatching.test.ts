import assert from "node:assert/strict";
import test from "node:test";
import { WORD_TOKEN_REGEX } from "./speakingWordMatching.ts";

const tokens = (text: string) => text.match(WORD_TOKEN_REGEX);

test("times and a.m./p.m. stay one word on the practice page", () => {
  assert.deepEqual(tokens("after five p.m. will"), ["after", "five", "p.m.", "will"]);
  assert.deepEqual(tokens("from 6:00 to 8:00 a.m., then"), ["from", "6:00", "to", "8:00", "a.m.", ",", "then"]);
  assert.deepEqual(tokens("It costs 3.5 dollars."), ["It", "costs", "3.5", "dollars", "."]);
});

test("sentence punctuation, apostrophes and hyphens are unchanged", () => {
  assert.deepEqual(tokens("It's a tour-guide. Why?"), ["It's", "a", "tour-guide", ".", "Why", "?"]);
  assert.deepEqual(tokens("Departures: 2 at"), ["Departures", ":", "2", "at"]);
  assert.deepEqual(tokens("It opens.Then"), ["It", "opens", ".", "Then"]);
});
