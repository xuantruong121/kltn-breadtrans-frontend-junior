import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IOS_INSTALLED_NOTICE,
  SPEECH_START_TIMEOUT_MS,
  speechErrorMessage,
  speechSupport,
} from "./speechSupport.ts";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

test("an iPhone running from the home screen gets no speech recognition", () => {
  // The API is on window there, but it never starts; asking would only show a
  // permission box that leaves the page dead.
  assert.equal(
    speechSupport({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true, hasApi: true }),
    "ios-installed",
  );
});

test("an iPad that calls itself a Mac is told apart by its touch screen", () => {
  assert.equal(
    speechSupport({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5, standalone: true, hasApi: true }),
    "ios-installed",
  );
  assert.equal(
    speechSupport({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0, standalone: true, hasApi: true }),
    "ok",
  );
});

test("Safari on an iPhone, outside the home-screen app, may still try", () => {
  assert.equal(
    speechSupport({ userAgent: IPHONE, maxTouchPoints: 5, standalone: false, hasApi: true }),
    "ok",
  );
});

test("Android and desktop Chrome may try, installed or not", () => {
  for (const standalone of [true, false]) {
    assert.equal(
      speechSupport({ userAgent: ANDROID, maxTouchPoints: 5, standalone, hasApi: true }),
      "ok",
    );
    assert.equal(
      speechSupport({ userAgent: DESKTOP, maxTouchPoints: 0, standalone, hasApi: true }),
      "ok",
    );
  }
});

test("a browser without the API is reported missing, before the iOS check", () => {
  assert.equal(
    speechSupport({ userAgent: DESKTOP, maxTouchPoints: 0, standalone: false, hasApi: false }),
    "missing",
  );
  assert.equal(
    speechSupport({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true, hasApi: false }),
    "missing",
  );
});

test("each recognition error gets its own plain message", () => {
  const codes = ["not-allowed", "service-not-allowed", "no-speech", "audio-capture", "network", "aborted"];
  const messages = codes.map((code) => speechErrorMessage(code));
  assert.equal(new Set(messages).size, codes.length, "no two codes share a message");
  assert.match(speechErrorMessage("not-allowed"), /micro/i);
  assert.match(speechErrorMessage("no-speech"), /nghe thấy/i);
});

test("the wait for listening to start outlasts a learner reading the permission box", () => {
  // The browser asks for the microphone before it fires `start`; a shorter wait
  // would cancel the attempt while the box is still open.
  assert.ok(SPEECH_START_TIMEOUT_MS >= 10_000);
  assert.ok(SPEECH_START_TIMEOUT_MS <= 30_000, "but a dead start must not hang the step for long");
});

test("an unknown or missing error code still gives a message the learner can act on", () => {
  for (const code of ["something-new", "", undefined, null]) {
    const message = speechErrorMessage(code);
    assert.ok(message.length > 0);
    assert.match(message, /Tiếp tục/);
  }
});

test("the notice for an installed iPhone app says where listening does work", () => {
  assert.match(IOS_INSTALLED_NOTICE, /Safari/);
  assert.match(IOS_INSTALLED_NOTICE, /iPhone/);
});
