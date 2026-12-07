import test from "node:test";
import assert from "node:assert/strict";
import {
  audioTrackKey,
  decideQuestionAudio,
  readAutoReplayPreference,
  shouldAutoPlay,
  writeAutoReplayPreference,
} from "./listeningAutoPlay.ts";

test("a published artifact is identified by its id, whatever the signed URL", () => {
  assert.equal(audioTrackKey("https://r2.example/a.mp3?X-Amz-Signature=1", 42), "artifact:42");
  assert.equal(audioTrackKey("https://r2.example/b.mp3?X-Amz-Signature=2", 42), "artifact:42");
});

test("without an artifact, the URL without its query string identifies the recording", () => {
  assert.equal(
    audioTrackKey("https://r2.example/q/7.mp3?X-Amz-Signature=abc", null),
    "https://r2.example/q/7.mp3",
  );
  assert.equal(audioTrackKey("https://cdn.example/q/7.mp3"), "https://cdn.example/q/7.mp3");
});

test("the next question plays by itself when its recording is new", () => {
  assert.equal(
    shouldAutoPlay({ requested: true, previousTrackKey: "artifact:1", trackKey: "artifact:2" }),
    true,
  );
  assert.equal(
    shouldAutoPlay({ requested: true, previousTrackKey: null, trackKey: "artifact:2" }),
    true,
  );
});

test("a dialogue question sharing the recording just heard does not replay it", () => {
  assert.equal(
    shouldAutoPlay({ requested: true, previousTrackKey: "artifact:5", trackKey: "artifact:5" }),
    false,
  );
});

test("nothing plays by itself unless the learner pressed Câu tiếp theo", () => {
  assert.equal(
    shouldAutoPlay({ requested: false, previousTrackKey: "artifact:1", trackKey: "artifact:2" }),
    false,
  );
});

test("same recording: the player is kept and left alone unless the learner asked for a replay", () => {
  const base = { loadedTrackKey: "artifact:5", trackKey: "artifact:5" };
  assert.deepEqual(decideQuestionAudio({ ...base, requested: true, autoReplay: false }), {
    action: "keep",
    play: false,
  });
  assert.deepEqual(decideQuestionAudio({ ...base, requested: false, autoReplay: true }), {
    action: "keep",
    play: false,
  });
});

test("same recording with auto-replay on: Câu tiếp theo restarts it", () => {
  assert.deepEqual(
    decideQuestionAudio({
      loadedTrackKey: "artifact:5",
      trackKey: "artifact:5",
      requested: true,
      autoReplay: true,
    }),
    { action: "restart", play: true },
  );
});

test("a different recording is loaded, and plays by itself only after Câu tiếp theo", () => {
  const base = { loadedTrackKey: "artifact:5", trackKey: "artifact:6" };
  assert.deepEqual(decideQuestionAudio({ ...base, requested: true, autoReplay: false }), {
    action: "load",
    play: true,
  });
  assert.deepEqual(decideQuestionAudio({ ...base, requested: true, autoReplay: true }), {
    action: "load",
    play: true,
  });
  assert.deepEqual(decideQuestionAudio({ ...base, requested: false, autoReplay: true }), {
    action: "load",
    play: false,
  });
});

test("nothing loaded yet: the first question loads and waits for Play", () => {
  assert.deepEqual(
    decideQuestionAudio({
      loadedTrackKey: null,
      trackKey: "artifact:5",
      requested: false,
      autoReplay: true,
    }),
    { action: "load", play: false },
  );
});

test("going back to an earlier recording counts as a different one", () => {
  assert.deepEqual(
    decideQuestionAudio({
      loadedTrackKey: "artifact:6",
      trackKey: "artifact:5",
      requested: true,
      autoReplay: false,
    }),
    { action: "load", play: true },
  );
});

test("auto-replay preference: off by default, remembered, tolerant of broken storage", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
  assert.equal(readAutoReplayPreference(storage), false);
  writeAutoReplayPreference(true, storage);
  assert.equal(readAutoReplayPreference(storage), true);
  writeAutoReplayPreference(false, storage);
  assert.equal(readAutoReplayPreference(storage), false);

  assert.equal(readAutoReplayPreference(null), false);
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readAutoReplayPreference(blocked), false);
  assert.doesNotThrow(() => writeAutoReplayPreference(true, blocked));
  assert.doesNotThrow(() => writeAutoReplayPreference(true, null));
});
