/**
 * Where the floating companion pet stays out of the way.
 *
 * The pet and its speech bubble sit in the bottom-right corner, which is where
 * assessment pages put their controls: the TOEIC exam page's part checkboxes
 * and start button, and the navigation of an attempt in progress. On those
 * pages, on the Entry Diagnostic and on level gates, the pet is not shown at all.
 */
export function isCompanionPetHidden(pathname: string, tab: string | null): boolean {
  if (pathname === "/diagnostic" || pathname.startsWith("/diagnostic/")) return true;
  if (pathname.startsWith("/gate/")) return true;
  // Onboarding: the bubble covered the "Tiếp tục" button (owner 2026-11-09).
  if (pathname === "/onboarding") return true;
  // Pháo Bánh Mì: the pet would sit on the answer box.
  if (pathname === "/arena/word-blaster") return true;
  // Hầm Bánh Mì: the pet would sit on the answers.
  if (pathname === "/arena/dungeon") return true;
  // Thám Tử Bánh Mì: the learner's pet is already in the scene as the assistant.
  if (pathname === "/arena/mystery") return true;
  if ((pathname === "/student" || pathname === "/hub") && (tab === "diagnostic" || tab === "diagnostic-result")) {
    return true;
  }
  // A TOEIC exam's detail page, its attempts and results; the exam list keeps the pet.
  if (pathname.startsWith("/exams/")) return true;
  if (pathname.startsWith("/toeic/") && pathname !== "/toeic/history") return true;
  return false;
}
