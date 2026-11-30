import test from "node:test";
import assert from "node:assert/strict";
import { getSafeRedirect } from "./safeRedirect.ts";

test("a path inside the site is kept", () => {
  assert.equal(getSafeRedirect("/dashboard"), "/dashboard");
  assert.equal(getSafeRedirect("  /practice/reading?level=BASIC  "), "/practice/reading?level=BASIC");
  assert.equal(getSafeRedirect("/exams/12#part-3"), "/exams/12#part-3");
});

test("empty and missing values give nothing", () => {
  assert.equal(getSafeRedirect(null), null);
  assert.equal(getSafeRedirect(undefined), null);
  assert.equal(getSafeRedirect(""), null);
  assert.equal(getSafeRedirect("   "), null);
});

test("an address outside the site is refused", () => {
  assert.equal(getSafeRedirect("https://evil.com"), null);
  assert.equal(getSafeRedirect("//evil.com"), null);
  assert.equal(getSafeRedirect("javascript:alert(1)"), null);
  assert.equal(getSafeRedirect("evil.com"), null);
});

test("backslash, tab and line breaks that browsers turn into // are refused", () => {
  assert.equal(getSafeRedirect("/\\evil.com"), null);
  assert.equal(getSafeRedirect("/\\/evil.com"), null);
  assert.equal(getSafeRedirect("/\t/evil.com"), null);
  assert.equal(getSafeRedirect("/\n/evil.com"), null);
  assert.equal(getSafeRedirect("/\r/evil.com"), null);
  assert.equal(getSafeRedirect("/ok\u0000/evil.com"), null);
});

test("an encoded backslash stays a plain path of this site", () => {
  assert.equal(getSafeRedirect("/%5Cevil.com"), "/%5Cevil.com");
});

test("the login page itself is never a target", () => {
  assert.equal(getSafeRedirect("/login"), null);
  assert.equal(getSafeRedirect("/login?redirect=/dashboard"), null);
});
