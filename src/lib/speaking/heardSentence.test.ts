import assert from "node:assert/strict";
import test from "node:test";

import {
  accuracyTier,
  alignHeardWords,
  diffAgainstCorrected,
  heardWordNote,
  MAX_IPA_WORDS,
  tokenizeSentence,
  wordsForIpa,
} from "./heardSentence.ts";

// Owner 2026-12-07: "The city to start at 5:00. In the evening." for
// "What time does the city tour start?".
const HEARD = "The city to start at 5:00. In the evening.";
const CORRECTED = "The city tour starts at 5:00 in the evening.";

const scores = (pairs: Array<[string, number | null]>) =>
  pairs.map(([word, accuracyScore]) => ({ word, accuracyScore }));

test("H01 each heard word gets its Azure accuracy, in order", () => {
  const tokens = alignHeardWords(
    "The city to start",
    scores([
      ["the", 97],
      ["city", 100],
      ["to", 98],
      ["start", 55],
    ]),
  );
  assert.deepEqual(
    tokens.map((t) => [t.norm, t.accuracy]),
    [
      ["the", 97],
      ["city", 100],
      ["to", 98],
      ["start", 55],
    ],
  );
});

test("H02 a figure keeps no score and does not push the next word out of place", () => {
  const tokens = alignHeardWords(
    HEARD,
    scores([
      ["the", 97],
      ["city", 100],
      ["to", 98],
      ["start", 90],
      ["at", 94],
      ["five", 100],
      ["in", 97],
      ["the", 97],
      ["evening", 61],
    ]),
  );
  const byNorm = Object.fromEntries(
    tokens.map((t) => [t.display, t.accuracy]),
  );
  assert.equal(byNorm["5:00."], null);
  assert.equal(byNorm["evening."], 61);
  assert.equal(byNorm["In"], 97);
});

test("H03 without scores every word is shown and none has a score", () => {
  for (const words of [undefined, null, []]) {
    const tokens = alignHeardWords(HEARD, words);
    assert.equal(tokens.length, 9);
    assert.ok(tokens.every((t) => t.accuracy === null));
  }
  assert.deepEqual(alignHeardWords("", scores([["a", 90]])), []);
  assert.deepEqual(alignHeardWords(undefined, undefined), []);
});

test("H04 a score that is not a number is no score", () => {
  const [token] = alignHeardWords("Hello", [
    { word: "hello", accuracyScore: Number.NaN },
  ]);
  assert.equal(token.accuracy, null);
});

test("H05 only plain English words can be looked up", () => {
  const tokens = tokenizeSentence("It's 5:00, tour-guide, café");
  assert.deepEqual(
    tokens.map((t) => t.lookup),
    ["it's", null, "tour-guide", null],
  );
});

test("H06 tier bars match the read-aloud colours", () => {
  assert.equal(accuracyTier(80), "good");
  assert.equal(accuracyTier(79), "fair");
  assert.equal(accuracyTier(60), "fair");
  assert.equal(accuracyTier(59), "poor");
  assert.equal(accuracyTier(null), "none");
  assert.equal(accuracyTier(undefined), "none");
  assert.equal(accuracyTier(Number.NaN), "none");
});

test("H07 'to start' against 'tour starts' marks two different words and the figure is left alone", () => {
  const heard = alignHeardWords(HEARD, []);
  const diff = diffAgainstCorrected(heard, CORRECTED);
  assert.deepEqual(diff.changes, [
    { heard: "to", corrected: "tour" },
    { heard: "start", corrected: "starts" },
  ]);
  assert.deepEqual(
    heard.filter((_, i) => diff.heardDiffers[i]).map((t) => t.norm),
    ["to", "start"],
  );
  assert.deepEqual(
    diff.correctedTokens.filter((_, i) => diff.correctedDiffers[i]).map((t) => t.norm),
    ["tour", "starts"],
  );
});

test("H08 a corrected sentence with the same words shows nothing", () => {
  const heard = alignHeardWords("The city tour starts at 5 in the evening.", []);
  const diff = diffAgainstCorrected(heard, "the city tour starts at 5 in the evening");
  assert.deepEqual(diff.changes, []);
  assert.ok(diff.heardDiffers.every((d) => !d));
});

test("H09 a figure and its spelling are not a mistake", () => {
  const heard = alignHeardWords("It starts at 5 in the evening", []);
  const diff = diffAgainstCorrected(heard, "It starts at five in the evening");
  assert.deepEqual(diff.changes, []);
  assert.ok(diff.heardDiffers.every((d) => !d));
  assert.ok(diff.correctedDiffers.every((d) => !d));
});

test("H10 an extra heard word and a missing word are told apart", () => {
  const extra = diffAgainstCorrected(
    alignHeardWords("I really like it", []),
    "I like it",
  );
  assert.deepEqual(extra.changes, [{ heard: "really", corrected: null }]);
  const missing = diffAgainstCorrected(
    alignHeardWords("I like", []),
    "I like it a lot",
  );
  assert.deepEqual(missing.changes, [
    { heard: null, corrected: "it" },
    { heard: null, corrected: "a" },
    { heard: null, corrected: "lot" },
  ]);
});

test("H11 no corrected sentence, or nothing heard, gives no changes", () => {
  const heard = alignHeardWords("Hello there", []);
  for (const corrected of [undefined, null, "", "   "]) {
    const diff = diffAgainstCorrected(heard, corrected);
    assert.deepEqual(diff.changes, []);
    assert.deepEqual(diff.heardDiffers, [false, false]);
  }
  assert.deepEqual(diffAgainstCorrected([], "Hello").changes, []);
});

test("H12 the note names both words, and a word form change says so", () => {
  assert.match(
    heardWordNote({ heard: "to", corrected: "tour" }),
    /nghe là "to", câu đúng là "tour"/,
  );
  assert.doesNotMatch(
    heardWordNote({ heard: "to", corrected: "tour" }),
    /dạng của từ/,
  );
  assert.match(
    heardWordNote({ heard: "start", corrected: "starts" }),
    /dạng của từ/,
  );
  assert.match(heardWordNote({ heard: "really", corrected: null }), /thừa/);
  assert.match(heardWordNote({ heard: null, corrected: "it" }), /bỏ sót/);
});

test("H13 words for IPA: plain words once each, figures left out, capped at the endpoint limit", () => {
  assert.deepEqual(
    wordsForIpa(["The city to start at 5:00.", "The city tour starts", undefined, null]),
    ["the", "city", "to", "start", "at", "tour", "starts"],
  );
  assert.deepEqual(wordsForIpa([]), []);
  const many = Array.from({ length: 100 }, (_, i) =>
    `w${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`,
  ).join(" ");
  assert.equal(wordsForIpa([many]).length, MAX_IPA_WORDS);
});
