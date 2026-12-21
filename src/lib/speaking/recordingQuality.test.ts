import assert from "node:assert/strict";
import test from "node:test";

import {
  assessRecording,
  chunkLevelDb,
  liveHint,
  measureSamples,
  QUALITY_THRESHOLDS,
  recordingChangeNote,
  savedRecordingNotes,
} from "./recordingQuality.ts";

const RATE = 16000;

/** `seconds` of a 220 Hz tone whose amplitude is `amplitude(t)`. */
function tone(seconds: number, amplitude: (t: number) => number): Float32Array {
  const out = new Float32Array(Math.floor(seconds * RATE));
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] = Math.sin(2 * Math.PI * 220 * t) * amplitude(t);
  }
  return out;
}

test("measureSamples separates the voice from the noise floor around pauses", () => {
  // 1 s of voice at about -23 dBFS, 1 s of faint hiss at about -60 dBFS.
  const levels = measureSamples(tone(2, (t) => (t < 1 ? 0.1 : 0.0014)));
  assert.ok(levels.speechDb > -28 && levels.speechDb < -18, `speech ${levels.speechDb}`);
  assert.ok(levels.noiseDb < -55, `noise ${levels.noiseDb}`);
  assert.equal(levels.durationMs, 2000);
  assert.equal(levels.clippingRatio, 0);
});

test("measureSamples counts clipped samples", () => {
  const loud = tone(1, () => 1);
  assert.ok(measureSamples(loud).clippingRatio > 0.05);
});

test("normal speech with pauses gets no block and no note", () => {
  const verdict = assessRecording(measureSamples(tone(3, (t) => (t % 1 < 0.7 ? 0.1 : 0.001))));
  assert.equal(verdict.blocked, null);
  assert.deepEqual(verdict.notes, []);
});

test("a whisper is blocked as inaudible", () => {
  const verdict = assessRecording(measureSamples(tone(2, () => 0.004)));
  assert.equal(verdict.blocked, "INAUDIBLE");
});

test("quiet but audible speech is sent with a note, not blocked", () => {
  // About -42 dBFS: below the quiet line, above the block line.
  const verdict = assessRecording(measureSamples(tone(2, (t) => (t % 1 < 0.7 ? 0.0112 : 0.0001))));
  assert.equal(verdict.blocked, null);
  assert.deepEqual(verdict.notes, ["QUIET"]);
});

test("a hum that never stops is flagged as a noisy room, never blocked", () => {
  const verdict = assessRecording(measureSamples(tone(3, () => 0.045)));
  assert.equal(verdict.blocked, null);
  assert.deepEqual(verdict.notes, ["NOISY"]);
});

test("the noise note needs enough audio to judge", () => {
  const verdict = assessRecording(measureSamples(tone(1, () => 0.045)));
  assert.deepEqual(verdict.notes, []);
});

test("clipping is flagged", () => {
  const verdict = assessRecording({ speechDb: -6, noiseDb: -60, clippingRatio: 0.05, durationMs: 2000 });
  assert.deepEqual(verdict.notes, ["CLIPPED"]);
});

test("rows saved before the level fields existed produce no verdict", () => {
  const verdict = assessRecording({ clippingRatio: 0, durationMs: 3000 });
  assert.equal(verdict.blocked, null);
  assert.deepEqual(verdict.notes, []);
});

test("a saved submission never shows the block text, a very quiet one shows the quiet note", () => {
  assert.deepEqual(
    savedRecordingNotes({ speechDb: -60, noiseDb: -80, clippingRatio: 0, durationMs: 3000 }),
    ["QUIET"],
  );
  assert.deepEqual(savedRecordingNotes({ speechDb: -24, noiseDb: -60, clippingRatio: 0, durationMs: 3000 }), []);
  assert.deepEqual(savedRecordingNotes(null), []);
  assert.deepEqual(savedRecordingNotes(undefined), []);
});

test("the thresholds keep the block line below the quiet line", () => {
  assert.ok(QUALITY_THRESHOLDS.blockSpeechDb < QUALITY_THRESHOLDS.quietSpeechDb);
});

test("liveHint stays quiet at the start and while the voice is healthy", () => {
  assert.equal(liveHint([-80, -80, -80]), null);
  const talking = Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? -50 : -24));
  assert.equal(liveHint(talking), null);
});

test("liveHint says nothing is heard after a moment of silence", () => {
  assert.equal(liveHint(Array.from({ length: 16 }, () => -70)), "NO_VOICE");
});

test("liveHint asks for a louder voice when the level stays low", () => {
  assert.equal(liveHint(Array.from({ length: 16 }, () => -44)), "TOO_QUIET");
});

test("liveHint flags a room whose noise never drops after two seconds, not before", () => {
  assert.equal(liveHint(Array.from({ length: 16 }, () => -30)), null);
  assert.equal(liveHint(Array.from({ length: 20 }, () => -30)), "NOISY");
});

test("liveHint does not call speech with short pauses a noisy room", () => {
  const talking = Array.from({ length: 20 }, (_, i) => (i % 6 === 0 ? -55 : -28));
  assert.equal(liveHint(talking), null);
});

test("chunkLevelDb measures only the chunks after the cursor", () => {
  const quiet = new Float32Array(1000).fill(0.001);
  const loud = new Float32Array(1000).fill(0.1);
  const all = chunkLevelDb([quiet, loud], 1);
  assert.equal(all.next, 2);
  assert.ok(Math.abs((all.db ?? 0) - -20) < 0.5, `loud chunk ${all.db}`);
  assert.deepEqual(chunkLevelDb([quiet, loud], 2), { db: null, next: 2 });
});

test("recordingChangeNote names a noisy or quiet recording that was not so last time", () => {
  assert.match(recordingChangeNote(["NOISY"], []) ?? "", /ồn/);
  assert.match(recordingChangeNote(["QUIET"], ["NOISY"]) ?? "", /nhỏ/);
  assert.equal(recordingChangeNote(["NOISY"], ["NOISY"]), null);
  assert.equal(recordingChangeNote([], ["NOISY"]), null);
  assert.equal(recordingChangeNote([], []), null);
});
