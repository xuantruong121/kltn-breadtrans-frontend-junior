/**
 * Only the picture brief is drawn at sentence size: a question or an opinion
 * prompt keeps the large word layout (owner 2026-12-18: commit 09e276a had
 * shrunk every task that is not read aloud). Reads the source text.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(
  path.resolve(import.meta.dirname, "../../app/(student)/speaking/[id]/page.tsx"),
  "utf8",
);

test("only a picture task draws its prompt at sentence size", () => {
  const render = page.split("const renderInteractiveTargetWords = (")[1];
  assert.match(render, /\n    if \(isPictureTask\) \{\r?\n      const parts = text\.split/);
});
