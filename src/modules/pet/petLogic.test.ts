/**
 * Deterministic Test Suite for Pet Domain Logic and Focus Mode Guard.
 * Uses Node.js native test runner (`node --test`).
 */

import { test } from "node:test";
import { getSpeciesIdFromPetName } from "./types.ts";
import assert from "node:assert/strict";
import {
  getPetSatietyState,
  getPetStatusCopy,
  getPetVisualState,
  canFeedPet,
  getFeedingInvalidationKeys,
  handleFeedFailure,
  shouldRenderCompanion,
  shouldRenderFloatingAiTutor,
  getPetRecommendation,
  resolveFloatingPetUIState,
  getFloatingPetBoundingBox,
  petLevelProgress,
  lockedSpeciesIds,
} from "./petLogic.ts";
import { isLearningFocusRoute } from "../../lib/practice/focusMode.ts";

test("getPetSatietyState: maps thresholds to deterministic states", () => {
  assert.equal(getPetSatietyState(100), "FULL");
  assert.equal(getPetSatietyState(80), "FULL");
  assert.equal(getPetSatietyState(79), "NORMAL");
  assert.equal(getPetSatietyState(50), "NORMAL");
  assert.equal(getPetSatietyState(49), "HUNGRY");
  assert.equal(getPetSatietyState(20), "HUNGRY");
  assert.equal(getPetSatietyState(19), "VERY_HUNGRY");
  assert.equal(getPetSatietyState(0), "VERY_HUNGRY");
});

test("getPetStatusCopy: generates state-aware Vietnamese copy", () => {
  // Case 1: Full but low health or happiness -> tired and unhappy
  assert.equal(
    getPetStatusCopy({
      petName: "Bready",
      satietyState: "FULL",
      health: 40,
      happiness: 30,
    }),
    "Bready đã no nhưng vẫn hơi mệt và buồn.",
  );

  // Case 2: Full and healthy
  assert.equal(
    getPetStatusCopy({
      petName: "Bready",
      satietyState: "FULL",
      health: 85,
      happiness: 90,
    }),
    "Bready đã no, chưa cần ăn thêm.",
  );

  // Case 3: Normal
  assert.equal(
    getPetStatusCopy({ petName: "Owly", satietyState: "NORMAL" }),
    "Owly đã ăn vừa đủ.",
  );

  // Case 4: Hungry
  assert.equal(
    getPetStatusCopy({ petName: "Mimi", satietyState: "HUNGRY" }),
    "Mimi đang đói và có thể ăn.",
  );

  // Case 5: Very hungry
  assert.equal(
    getPetStatusCopy({ petName: "Foxy", satietyState: "VERY_HUNGRY" }),
    "Foxy đang rất đói.",
  );
});

test("Pet Visual State: resolves deterministic poses with correct priority", () => {
  // 1. Level up has highest priority
  assert.equal(
    getPetVisualState({
      isLevelUp: true,
      isJustFed: true,
      health: 20,
      canFeed: false,
    }),
    "levelup",
  );

  // 2. Just fed has next priority
  assert.equal(
    getPetVisualState({
      isJustFed: true,
      health: 30,
      canFeed: false,
    }),
    "fed",
  );

  // 3. Learning route state
  assert.equal(
    getPetVisualState({
      isLearningRoute: true,
      health: 80,
      happiness: 85,
      canFeed: true,
    }),
    "learning",
  );

  // 4. Hungry state when health < 40 or happiness < 40
  assert.equal(
    getPetVisualState({
      health: 35,
      happiness: 80,
      canFeed: true,
    }),
    "hungry",
  );
  assert.equal(
    getPetVisualState({
      health: 80,
      happiness: 30,
      canFeed: true,
    }),
    "hungry",
  );

  // 5. Full state when the server marks the pet as naturally full
  assert.equal(
    getPetVisualState({
      health: 80,
      happiness: 80,
      canFeed: false,
      satietyState: "FULL",
    }),
    "fed",
  );

  // 6. Default idle state
  assert.equal(
    getPetVisualState({
      health: 85,
      happiness: 90,
      canFeed: true,
      satietyState: "NORMAL",
    }),
    "idle",
  );
});

test("canFeedPet: evaluates eligibility strictly from backend metadata and user balance", () => {
  // Case: canFeed === true and sufficient balance
  const resultEligible = canFeedPet({ canFeed: true, satiety: 60, feedCost: 10 }, 50);
  assert.equal(resultEligible.allowed, true);
  assert.equal(resultEligible.feedCost, 10);

  // Case: satiety = 79 (< 80) is eligible to feed
  const resultSatiety79 = canFeedPet({ canFeed: true, satiety: 79, feedCost: 20 }, 50);
  assert.equal(resultSatiety79.allowed, true);

  // Case: canFeed === true but custom backend feedCost (e.g. 15) and insufficient balance
  const resultLowBalance = canFeedPet({ canFeed: true, feedCost: 15 }, 12);
  assert.equal(resultLowBalance.allowed, false);
  assert.equal(resultLowBalance.feedCost, 15);
  assert.match(resultLowBalance.reason || "", /cần ít nhất 15 Bánh Mì/i);

  // Case: satiety = 80 is FULL -> rejected
  const resultSatiety80 = canFeedPet({ satiety: 80, feedCost: 10 }, 100);
  assert.equal(resultSatiety80.allowed, false);
  assert.match(resultSatiety80.reason || "", /đang no/);

  // Case: low health (40) but satiety 95 (FULL) -> low health does NOT make full pet hungry!
  const resultFullLowHealth = canFeedPet(
    { canFeed: false, satiety: 95, satietyState: "FULL", feedCost: 10 },
    100,
  );
  assert.equal(resultFullLowHealth.allowed, false);
  assert.match(resultFullLowHealth.reason || "", /đang no/);

  // Case: null or undefined pet data
  const resultNoPet = canFeedPet(null, 50);
  assert.equal(resultNoPet.allowed, false);
  assert.match(resultNoPet.reason || "", /Chưa có thông tin/);
});

test("Feed Success Invalidation Keys: includes all required query keys", () => {
  const userId = 42;
  const keys = getFeedingInvalidationKeys(userId);

  // Must include pet query, user stats, profile, dashboard today, market balance
  assert.deepEqual(keys, [
    ["my-pet", 42],
    ["user-stats", 42],
    ["profile", 42],
    ["dashboard-today", 42],
    "market-balance",
  ]);
});

test("Feed Failure: preserves balance without local mutation and maps error message", () => {
  const initialBalance = 75;
  const backendError = {
    response: {
      data: {
        message: "Bạn chưa đủ Bánh Mì để thực hiện thao tác này.",
      },
    },
  };

  const outcome = handleFeedFailure(backendError, initialBalance);
  // Guarantee zero local balance decrement on error
  assert.equal(outcome.balance, initialBalance);
  assert.equal(
    outcome.errorMessage,
    "Bạn chưa đủ Bánh Mì để thực hiện thao tác này.",
  );
});

test("Practice Focus Mode: hides companion and suppresses FloatingAiTutor", () => {
  // During active assessments (isFocusMode === true)
  assert.equal(shouldRenderCompanion(true), false);
  assert.equal(shouldRenderFloatingAiTutor(true), false);

  // Outside active assessments (dashboard, catalogs, overview)
  assert.equal(shouldRenderCompanion(false), true);
  assert.equal(shouldRenderFloatingAiTutor(false), true);
});

test("Pet recommendation: uses the first actionable incomplete quest", () => {
  assert.deepEqual(
    getPetRecommendation([
      { title: "Đã xong", isCompleted: true, actionUrl: "/dashboard" },
      {
        title: "Học từ vựng",
        description: "Ôn 10 từ mới",
        isCompleted: false,
        actionLabel: "Học ngay",
        actionUrl: "/flashcard/1",
      },
    ]),
    {
      title: "Học từ vựng",
      description: "Ôn 10 từ mới",
      actionLabel: "Học ngay",
      actionUrl: "/flashcard/1",
    },
  );
  assert.equal(getPetRecommendation([{ isCompleted: true, actionUrl: "/dashboard" }]), null);
});

test("Route Focus Visibility: low-focus discovery routes show companion, active learning routes hide companion", () => {
  // Low-focus pages: companion is visible
  const discoveryRoutes = [
    "/dashboard",
    "/",
    "/dashboard",
    "/flashcard",
    "/grammar",
    "/flashcard",
    "/learn",
    "/market",
    "/arena",
    "/pet",
    "/hub",
  ];

  for (const route of discoveryRoutes) {
    const isFocus = isLearningFocusRoute(route);
    assert.equal(isFocus, false, `Route ${route} should not be in focus mode`);
    assert.equal(shouldRenderCompanion(isFocus), true);
  }

  // Active learning assessments: companion must be hidden
  assert.equal(isLearningFocusRoute("/listening/123"), true); // active quiz
  assert.equal(isLearningFocusRoute("/toeic/attempts/99"), true); // active TOEIC attempt
  assert.equal(isLearningFocusRoute("/speaking/45"), true); // active speaking recording
  assert.equal(isLearningFocusRoute("/writing/67"), true); // active writing editor
  assert.equal(isLearningFocusRoute("/flashcard/88"), true); // active vocab exercise
  assert.equal(isLearningFocusRoute("/vocabulary/study"), true); // active flashcard study
  // Diagnostic is stateful; active focus is supplied by the runtime override.
  assert.equal(isLearningFocusRoute("/diagnostic"), false);
  assert.equal(isLearningFocusRoute("/diagnostic/1"), false);

  // Transition back to low-focus: visible again
  assert.equal(shouldRenderCompanion(isLearningFocusRoute("/listening/123")), false);
  assert.equal(shouldRenderCompanion(isLearningFocusRoute("/exams")), true);
});

test("Floating UI States: transitions cleanly between HIDDEN, COLLAPSED, MESSAGE, and EXPANDED", () => {
  // 1. Focus mode forces HIDDEN regardless of expansion or messages
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: true, isExpanded: true, hasMessage: true }),
    "HIDDEN",
  );
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: true, isExpanded: false, hasMessage: false }),
    "HIDDEN",
  );

  // 2. Outside focus mode, when expanded -> EXPANDED
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: false, isExpanded: true, hasMessage: true }),
    "EXPANDED",
  );
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: false, isExpanded: true, hasMessage: false }),
    "EXPANDED",
  );

  // 3. Has pending message -> MESSAGE
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: false, isExpanded: false, hasMessage: true }),
    "MESSAGE",
  );

  // 4. Default -> COLLAPSED
  assert.equal(
    resolveFloatingPetUIState({ isFocusMode: false, isExpanded: false, hasMessage: false }),
    "COLLAPSED",
  );
});

test("Student layout: companion uses the right floating slot", () => {
  const viewports = [
    { name: "desktop", width: 1440 },
    { name: "tablet", width: 768 },
    { name: "mobile", width: 390 },
  ] as const;

  for (const vp of viewports) {
    const petBox = getFloatingPetBoundingBox(vp.name, vp.width);
    // The student tutor launcher is opened from the pet, so only one
    // floating control is rendered. Verify the pet remains in the right slot.
    assert.ok(petBox.x1 >= 0, `Pet left should be >= 0 on ${vp.name}`);
    assert.ok(petBox.x2 <= vp.width, `Pet right should be <= screen width on ${vp.name}`);
    assert.ok(petBox.x1 > vp.width / 2, `Pet should be on the right side on ${vp.name}`);
  }
});


test("petLevelProgress follows the backend rule floor(exp / 1000) + 1", () => {
  assert.deepEqual(petLevelProgress(0), {
    level: 1,
    nextLevel: 2,
    expInLevel: 0,
    expPerLevel: 1000,
    expToNext: 1000,
    percent: 0,
  });
  const mid = petLevelProgress(1235);
  assert.equal(mid.level, 2);
  assert.equal(mid.expInLevel, 235);
  assert.equal(mid.expToNext, 765);
  assert.equal(mid.percent, 24);
  // Exactly on a boundary the pet has just reached the next level.
  assert.equal(petLevelProgress(2000).level, 3);
  assert.equal(petLevelProgress(2000).expInLevel, 0);
  // Missing or broken values never show a negative or NaN bar.
  assert.equal(petLevelProgress(undefined).percent, 0);
  assert.equal(petLevelProgress(-50).level, 1);
});

test("petLevelProgress keeps a stored level that ran ahead of its EXP", () => {
  // Demo pet stored at Cấp 4 with 60 EXP: next is Cấp 5 at 4,000 EXP.
  const demo = petLevelProgress(60, 4);
  assert.equal(demo.level, 4);
  assert.equal(demo.nextLevel, 5);
  assert.equal(demo.expInLevel, 0);
  assert.equal(demo.expToNext, 3940);
  assert.equal(demo.percent, 0);
  // A consistent pet reads the same with or without its stored level.
  assert.deepEqual(petLevelProgress(1235, 2), petLevelProgress(1235));
});

test("Bun stays locked until the shop order exists", () => {
  assert.deepEqual(lockedSpeciesIds(undefined), ["petbun"]);
  assert.deepEqual(lockedSpeciesIds(["streak-freeze"]), ["petbun"]);
  assert.deepEqual(lockedSpeciesIds(["pet-bun", "double-bread"]), []);
});

test("a pet named Bun by the seed is Bready; only the bought key is Bun", () => {
  assert.equal(getSpeciesIdFromPetName("Bun"), "bready");
  assert.equal(getSpeciesIdFromPetName("petbun"), "petbun");
  assert.equal(getSpeciesIdFromPetName("Pet Bun đồng hành"), "petbun");
});

test("Pet recommendation: carries the quest type when there is one, and only then", () => {
  const withType = getPetRecommendation([
    { type: "DO_READING", title: "Luyện đọc hiểu 1 bài", isCompleted: false, actionUrl: "/reading" },
  ]);
  assert.equal(withType?.type, "DO_READING");
  const without = getPetRecommendation([{ title: "x", isCompleted: false, actionUrl: "/x" }]);
  assert.equal("type" in (without ?? {}), false);
});
