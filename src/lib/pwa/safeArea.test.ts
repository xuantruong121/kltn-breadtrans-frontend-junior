import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the page asks for the whole screen, so iOS reports the safe areas", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /viewportFit: "cover"/);
  const nav = readFileSync("src/components/navigation/MobileBottomNav.tsx", "utf8");
  assert.match(nav, /env\(safe-area-inset-bottom\)/);
});
