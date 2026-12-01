import test from "node:test";
import assert from "node:assert/strict";
import { REMEMBER_CHOICE_KEY, saveRememberChoice, takeRememberChoice } from "./rememberChoice.ts";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

test("a ticked box survives the trip to Google and is read once", () => {
  const storage = fakeStorage();
  saveRememberChoice(true, storage);
  assert.equal(storage.data.get(REMEMBER_CHOICE_KEY), "1");
  assert.equal(takeRememberChoice(storage), true);
  assert.equal(storage.data.has(REMEMBER_CHOICE_KEY), false);
  assert.equal(takeRememberChoice(storage), false);
});

test("an unticked box reads as false", () => {
  const storage = fakeStorage();
  saveRememberChoice(false, storage);
  assert.equal(storage.data.get(REMEMBER_CHOICE_KEY), "0");
  assert.equal(takeRememberChoice(storage), false);
});

test("a missing or strange value reads as false and is cleared", () => {
  assert.equal(takeRememberChoice(fakeStorage()), false);
  const odd = fakeStorage({ [REMEMBER_CHOICE_KEY]: "yes" });
  assert.equal(takeRememberChoice(odd), false);
  assert.equal(odd.data.has(REMEMBER_CHOICE_KEY), false);
});

test("without storage nothing throws and the answer is false", () => {
  saveRememberChoice(true, null);
  assert.equal(takeRememberChoice(null), false);
});

test("a storage that throws is treated as no storage", () => {
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  saveRememberChoice(true, broken);
  assert.equal(takeRememberChoice(broken), false);
});
