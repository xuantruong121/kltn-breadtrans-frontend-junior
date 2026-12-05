import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the page asks for the whole screen, so iOS reports the safe areas", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /viewportFit: "cover"/);
  const nav = readFileSync("src/components/navigation/MobileBottomNav.tsx", "utf8");
  assert.match(nav, /env\(safe-area-inset-bottom\)/);
});

test("every footer pinned in a practice room clears the home indicator", () => {
  for (const file of [
    "src/app/(student)/speaking/[id]/page.tsx",
    "src/components/listening/ListeningComprehensionWorkspace.tsx",
    "src/components/writing/PictureWritingWorkspace.tsx",
    "src/components/writing/SentenceTranslationWorkspace.tsx",
    "src/modules/grammar/components/GrammarQuiz.tsx",
    "src/modules/vocab/components/StudyFooter.tsx",
  ]) {
    const footer = /<footer[\s\S]{0,400}/.exec(readFileSync(file, "utf8"))?.[0] ?? "";
    assert.match(footer, /env\(safe-area-inset-bottom\)/, file);
  }
});
