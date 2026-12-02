import test from "node:test";
import assert from "node:assert/strict";
import { landingRedirectTarget } from "./landingRedirect.ts";

test("a visitor without an account stays on the landing page", () => {
  assert.equal(landingRedirectTarget(null), null);
  assert.equal(landingRedirectTarget(undefined), null);
});

test("a signed-in learner goes to the dashboard", () => {
  assert.equal(landingRedirectTarget({ role: "STUDENT" }), "/dashboard");
});

test("a signed-in admin goes to the admin home", () => {
  assert.equal(landingRedirectTarget({ role: "ADMIN" }), "/admin");
});

test("a user with an unknown role is treated as a learner", () => {
  assert.equal(landingRedirectTarget({}), "/dashboard");
});
