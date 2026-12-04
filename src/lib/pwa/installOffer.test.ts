import { test } from "node:test";
import assert from "node:assert/strict";

import { installPlatform, shouldOffer } from "./installOffer.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

const env = (userAgent: string, extra: Partial<Parameters<typeof installPlatform>[0]> = {}) => ({
  userAgent,
  hasPrompt: false,
  standalone: false,
  maxTouchPoints: 5,
  ...extra,
});

test("a browser that offered its install dialog uses it", () => {
  assert.equal(installPlatform(env(ANDROID_CHROME, { hasPrompt: true })), "prompt");
});

test("iPhone Safari gets the share-menu instructions", () => {
  assert.equal(installPlatform(env(IPHONE_SAFARI)), "ios");
});

test("an installed app offers nothing", () => {
  assert.equal(installPlatform(env(IPHONE_SAFARI, { standalone: true })), null);
  assert.equal(installPlatform(env(ANDROID_CHROME, { hasPrompt: true, standalone: true })), null);
});

test("Chrome, Edge and Firefox on iPhone have the share menu too", () => {
  for (const mark of ["CriOS/130", "FxiOS/130", "EdgiOS/130"]) {
    assert.equal(installPlatform(env(`${IPHONE_SAFARI} ${mark}`)), "ios", mark);
  }
});

test("in-app browsers cannot install", () => {
  for (const mark of ["FBAN/FBIOS", "Zalo/1", "Instagram 1", "Line/1"]) {
    assert.equal(installPlatform(env(`${IPHONE_SAFARI} ${mark}`)), null, mark);
  }
  // An in-app web view drops the "Safari" token.
  assert.equal(installPlatform(env("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148")), null);
});

test("Android without an install event offers nothing: already installed or unsupported", () => {
  assert.equal(installPlatform(env(ANDROID_CHROME)), null);
});

const offer = { role: "STUDENT", standalone: false, alreadyShown: false, dismissed: false };

test("offered to a signed-in learner, once a session", () => {
  assert.equal(shouldOffer(offer), true);
  assert.equal(shouldOffer({ ...offer, alreadyShown: true }), false);
});

test("not offered to guests, admins, the installed app or after \"Không nhắc nữa\"", () => {
  assert.equal(shouldOffer({ ...offer, role: null }), false);
  assert.equal(shouldOffer({ ...offer, role: "ADMIN" }), false);
  assert.equal(shouldOffer({ ...offer, standalone: true }), false);
  assert.equal(shouldOffer({ ...offer, dismissed: true }), false);
});
