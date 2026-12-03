import { test } from "node:test";
import assert from "node:assert/strict";

import { sessionOver } from "./sessionOver.ts";

test("a refused refresh ends the session", () => {
  assert.equal(sessionOver({ response: { status: 401 } }), true);
});

test("a network fault or a server error does not", () => {
  assert.equal(sessionOver({ message: "Network Error" }), false);
  assert.equal(sessionOver({ response: { status: 500 } }), false);
  assert.equal(sessionOver({ response: { status: 429 } }), false);
  assert.equal(sessionOver(new Error("bad body")), false);
  assert.equal(sessionOver(null), false);
});
