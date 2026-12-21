/**
 * What changed between two recordings of the same exercise (owner 2026-12-18:
 * only the total score was compared). "Wrong" is what the learner sees marked:
 * left out, or an accuracy under 80%.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { compareSpeakingAttempts, groupWordsByNote, wordProblemLabel } from "./attemptComparison.ts";

const word = (text: string, score: number, omitted = false) => ({
  word: text,
  accuracyScore: omitted ? 0 : score,
  errorType: omitted ? ("Omission" as const) : score >= 60 ? ("None" as const) : ("Mispronunciation" as const),
  isCorrect: !omitted && score >= 60,
});
const feedback = (words: ReturnType<typeof word>[], extra: Record<string, unknown> = {}) => ({
  clarity: "Good",
  feedback: "",
  problematicWords: [],
  suggestions: [],
  words,
  ...extra,
});
const names = (list: Array<{ word: string }>) => list.map((w) => w.word);

test("read aloud: each word is fixed, still wrong or newly wrong by its place in the text", () => {
  const previous = feedback([word("The", 95), word("library", 40), word("is", 0, true), word("open.", 70)]);
  const current = feedback([word("The", 50), word("library", 90), word("is", 85), word("open.", 75)]);
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: "The library is open." })!;
  assert.deepEqual(names(result.words.fixed), ["library", "is"]);
  assert.deepEqual(names(result.words.still), ["open"]);
  assert.deepEqual(names(result.words.fresh), ["The"]);
  assert.equal(result.words.fixed[1].beforeOmitted, true);
  assert.equal(result.words.still[0].before, 70);
  assert.equal(result.words.still[0].after, 75);
});

test("read aloud: the same word twice is compared occurrence by occurrence", () => {
  const previous = feedback([word("the", 90), word("cat", 90), word("the", 30)]);
  const current = feedback([word("the", 90), word("cat", 90), word("the", 90)]);
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: "the cat the" })!;
  assert.deepEqual(names(result.words.fixed), ["the"]);
  assert.deepEqual(result.words.fresh, []);
});

test("read aloud: a text of several sentences counts wrong words per sentence", () => {
  const text = "Show your card. Ask at the desk.";
  const previous = feedback(text.split(" ").map((w) => word(w, w.startsWith("card") ? 40 : 90)));
  const current = feedback(text.split(" ").map((w) => word(w, w === "desk." || w === "Ask" ? 30 : 90)));
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: text })!;
  assert.deepEqual(result.sentences, [
    { text: "Show your card.", before: 1, after: 0 },
    { text: "Ask at the desk.", before: 0, after: 2 },
  ]);
});

test("one sentence needs no per-sentence list", () => {
  const one = feedback([word("Hello", 90)]);
  assert.deepEqual(compareSpeakingAttempts(one, one, { scripted: true, targetText: "Hello" })!.sentences, []);
});

test("free answer: words are matched by spelling; a word not said again is not called fixed", () => {
  const previous = feedback([word("tour", 40), word("starts", 50), word("five", 30)]);
  const current = feedback([word("The", 90), word("tour", 92), word("starts", 55), word("at", 20)]);
  const result = compareSpeakingAttempts(current, previous, { scripted: false, targetText: "When?" })!;
  assert.deepEqual(names(result.words.fixed), ["tour"]);
  assert.deepEqual(names(result.words.still), ["starts"]);
  assert.deepEqual(names(result.words.fresh), ["at"]);
});

test("free answer: scores, grammar and last time's sentence mistakes are compared", () => {
  const errors = [
    { original: "the city to start", corrected: "the city tour starts", explanation: "Thiếu động từ." },
    { original: "in five", corrected: "at five", explanation: "Giờ dùng at." },
    { original: "by bus to", corrected: "by bus", explanation: "Thừa to." },
  ];
  const previous = feedback([], { pronunciationScore: 7, contentScore: 6, contentGrammar: "CLEAR_ERRORS", contentErrors: errors });
  const current = feedback([], {
    pronunciationScore: 8.2,
    contentScore: 8,
    contentGrammar: "MINOR_ERRORS",
    transcript: "The city tour starts in five",
  });
  const result = compareSpeakingAttempts(current, previous, { scripted: false, targetText: "When?" })!;
  assert.deepEqual(result.free!.pronunciation, { before: 7, after: 8.2 });
  assert.deepEqual(result.free!.content, { before: 6, after: 8 });
  assert.deepEqual(result.free!.grammar, { before: "CLEAR_ERRORS", after: "MINOR_ERRORS" });
  assert.deepEqual(result.free!.fixedErrors.map((e) => e.original), ["the city to start"]);
  assert.deepEqual(result.free!.remainingErrors.map((e) => e.original), ["in five"]);
});

test("nothing is compared with or against a silent recording", () => {
  const spoken = feedback([word("Hello", 90)]);
  const silent = feedback([word("Hello", 0, true)], { isSilentOrNoSpeech: true });
  assert.equal(compareSpeakingAttempts(spoken, silent, { scripted: true, targetText: "Hello" }), null);
  assert.equal(compareSpeakingAttempts(silent, spoken, { scripted: true, targetText: "Hello" }), null);
  assert.equal(compareSpeakingAttempts(spoken, null, { scripted: true, targetText: "Hello" }), null);
});

test("how a word was wrong is said in words", () => {
  assert.equal(wordProblemLabel(true, 0), "bỏ sót");
  assert.equal(wordProblemLabel(false, 45.4), "đọc chưa đúng 45%");
});

test("read aloud: the part scores say where the total went down", () => {
  const words = [word("The", 95), word("cat.", 95)];
  const previous = feedback(words, { accuracyScore: 95, fluencyScore: 98, completenessScore: 100 });
  const current = feedback(words, { accuracyScore: 94, fluencyScore: 80, completenessScore: 100 });
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: "The cat." })!;
  assert.deepEqual(
    result.scores.map((s) => [s.label, s.before, s.after]),
    [
      ["Chính xác", 95, 94],
      ["Trôi chảy", 98, 80],
      ["Đầy đủ", 100, 100],
    ],
  );
  assert.deepEqual(result.mainDrop, { label: "Trôi chảy", before: 98, after: 80 });
});

test("read aloud: no part score fell by 3 points or more means no main drop", () => {
  const words = [word("The", 95)];
  const previous = feedback(words, { accuracyScore: 95, fluencyScore: 90, completenessScore: 100 });
  const current = feedback(words, { accuracyScore: 94, fluencyScore: 89, completenessScore: 100 });
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: "The" })!;
  assert.equal(result.mainDrop, null);
});

test("read aloud: a word that lost 10 points but is still 80 or more is listed as slipped", () => {
  const previous = feedback([word("The", 98), word("cat", 95), word("sat", 90)]);
  const current = feedback([word("The", 82), word("cat", 90), word("sat", 70)]);
  const result = compareSpeakingAttempts(current, previous, { scripted: true, targetText: "The cat sat" })!;
  assert.deepEqual(names(result.words.slipped), ["The"]);
  assert.deepEqual(names(result.words.fresh), ["sat"]);
  assert.equal(result.words.slipped[0].before, 98);
  assert.equal(result.words.slipped[0].after, 82);
});

test("free answers have no part scores to compare", () => {
  const previous = feedback([word("hello", 90)], { pronunciationScore: 8, contentScore: 7 });
  const current = feedback([word("hello", 90)], { pronunciationScore: 8, contentScore: 7 });
  const result = compareSpeakingAttempts(current, previous, { scripted: false, targetText: "" })!;
  assert.deepEqual(result.scores, []);
  assert.equal(result.mainDrop, null);
});

test("words with the same note share one line, in the order they first appear", () => {
  const compared = (name: string, omittedNow: boolean, after: number) => ({
    word: name,
    before: 90,
    after,
    beforeOmitted: false,
    afterOmitted: omittedNow,
  });
  const words = [
    compared("library", false, 22),
    compared("is", true, 0),
    compared("open", true, 0),
    compared("to", false, 22),
    compared("from", true, 0),
  ];
  const groups = groupWordsByNote(words, (w) => wordProblemLabel(w.afterOmitted, w.after));
  assert.deepEqual(groups, [
    { note: "đọc chưa đúng 22%", words: ["library", "to"] },
    { note: "bỏ sót", words: ["is", "open", "from"] },
  ]);
});

test("a word said twice stays twice in its group, and no words gives no groups", () => {
  const w = { word: "the", before: 90, after: 0, beforeOmitted: false, afterOmitted: true };
  assert.deepEqual(groupWordsByNote([w, w], () => "bỏ sót"), [{ note: "bỏ sót", words: ["the", "the"] }]);
  assert.deepEqual(groupWordsByNote([], () => "x"), []);
});
