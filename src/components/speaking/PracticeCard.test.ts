import test from "node:test";
import assert from "node:assert/strict";
import {
  computePracticeCardStatus,
  matchesDifficulty,
  resolveDifficultyBadge,
  resolveFormatTag,
  resolvePedagogicalDescription,
  resolveSkillTags,
  resumeExerciseId,
  type PracticeExerciseItem,
} from "./practiceCardLogic.ts";

test("PracticeCard State Machine: accurately detects COMPLETED state", () => {
  const status = computePracticeCardStatus({
    isAuthenticated: true,
    practiceSet: { exerciseCount: 4, completedCount: 4, isCompleted: true },
  });
  assert.equal(status, "COMPLETED");
});

test("PracticeCard State Machine: spotlight does not imply learner progress", () => {
  const status = computePracticeCardStatus({
    isAuthenticated: true,
    practiceSet: { exerciseCount: 4, completedCount: 0, isCompleted: false },
    isSpotlight: true,
  });
  assert.equal(status, "NOT_STARTED");
});

test("PracticeCard State Machine: partial child completion is IN_PROGRESS", () => {
  const status = computePracticeCardStatus({
    isAuthenticated: true,
    practiceSet: { exerciseCount: 4, completedCount: 2, isCompleted: false },
  });
  assert.equal(status, "IN_PROGRESS");
});

test("PracticeCard State Machine: accurately detects NOT_STARTED state", () => {
  const status = computePracticeCardStatus({
    isAuthenticated: true,
    practiceSet: { exerciseCount: 4, completedCount: 0, isCompleted: false },
  });
  assert.equal(status, "NOT_STARTED");
});

test("PracticeCard State Machine: accurately detects LOCKED state for unauthenticated guests", () => {
  const status = computePracticeCardStatus({
    isAuthenticated: false,
    practiceSet: { exerciseCount: 4, completedCount: 0, isCompleted: false },
  });
  assert.equal(status, "LOCKED");
});

test("PracticeCard Format Tag: resolves format badge accurately", () => {
  const readAloudEx: PracticeExerciseItem = {
    id: 1,
    title: "Read Aloud — Office Announcement",
    targetText: "Secret prompt sentence that should not leak",
    difficulty: "BEGINNER",
  };
  assert.equal(resolveFormatTag(readAloudEx), "Đọc thành tiếng");

  const questionEx: PracticeExerciseItem = {
    id: 2,
    title: "Question Response 1",
    targetText: "Another prompt sentence",
    difficulty: "INTERMEDIATE",
  };
  assert.equal(resolveFormatTag(questionEx), "Phản hồi câu hỏi");

  const opinionEx: PracticeExerciseItem = {
    id: 3,
    title: "Express an Opinion",
    targetText: "Another secret prompt",
    difficulty: "ADVANCED",
  };
  assert.equal(resolveFormatTag(opinionEx), "Bày tỏ quan điểm");

  const pronunciationEx: PracticeExerciseItem = {
    id: 4,
    title: "Pronunciation Foundations",
    targetText: "Another secret prompt",
    difficulty: "BEGINNER",
  };
  assert.equal(resolveFormatTag(pronunciationEx), "Âm vị học");

  const toeicEx: PracticeExerciseItem = {
    id: 7,
    title: "Luyện nhiệm vụ TOEIC Speaking",
    targetText: "Another secret prompt",
    difficulty: "INTERMEDIATE",
    practiceSet: {
      key: "toeic-speaking-practice",
      title: "Luyện nhiệm vụ TOEIC Speaking",
      description:
        "Luyện theo nhóm nhiệm vụ đọc thành tiếng, mô tả và phản hồi trong TOEIC Speaking.",
      exerciseCount: 4,
      completedCount: 0,
      exerciseIds: [25, 26, 27, 28],
      difficultyLabel: "Trung cấp",
      position: 7,
      isCompleted: false,
    },
  };
  assert.equal(resolveFormatTag(toeicEx), "Mô phỏng TOEIC");
});

test("PracticeCard Pedagogical Description: produces concise objective without content leakage", () => {
  const secretSentence =
    "Customers may return unused items within thirty days for a full refund.";
  const exercise: PracticeExerciseItem = {
    id: 10,
    title: "Read Aloud — Store Return Policy",
    targetText: secretSentence,
    difficulty: "BEGINNER",
  };

  const desc = resolvePedagogicalDescription(exercise);

  // Must not leak the actual prompt sentence
  assert.equal(desc.includes(secretSentence), false);
  assert.equal(desc.includes("thirty days"), false);
  assert.equal(desc.includes("full refund"), false);
  // With no description of its own the card shows none
  assert.equal(desc, "");
});

test("PracticeCard Skill Tags: resolves high-level skills without vocabulary or phoneme leaks", () => {
  const secretSentence =
    "The financial director confirmed the schedule for the presentation.";
  const exercise: PracticeExerciseItem = {
    id: 11,
    title: "Read Aloud — Presentation Schedule",
    targetText: secretSentence,
    difficulty: "INTERMEDIATE",
  };

  const tags = resolveSkillTags(exercise);

  assert.ok(tags.length >= 1 && tags.length <= 2);
  // Verify no raw prompt words leaked
  assert.equal(tags.includes("financial"), false);
  assert.equal(tags.includes("director"), false);
  assert.equal(tags.includes("presentation"), false);
  // Verify no raw phoneme slashes leaked
  assert.ok(tags.every((t) => !t.includes("/")));
});

test("PracticeCard Skill Tags: office tags come from the set's Lĩnh vực, not the old Phân loại (owner 2026-11-22)", () => {
  const setOf = (code: string) => ({
    key: `set-${code}`,
    title: "Trao đổi với khách hàng",
    description: "Luyện nói theo tình huống.",
    tracks: [{ code, name: code, sortOrder: 10 }],
    exerciseCount: 3,
    completedCount: 0,
    exerciseIds: [1, 2, 3],
    difficultyLabel: "Trung cấp",
    position: 1,
    isCompleted: false,
  });
  const office: PracticeExerciseItem = {
    id: 21,
    title: "Trao đổi với khách hàng",
    difficulty: "INTERMEDIATE",
    practiceSet: setOf("OFFICE_BUSINESS"),
  };
  assert.deepEqual(resolveSkillTags(office), ["Từ vựng công sở", "Ngữ điệu chuẩn"]);
  assert.deepEqual(
    resolveSkillTags({ ...office, practiceSet: setOf("HOSPITALITY_TOURISM") }),
    ["Phát âm chuẩn", "Độ lưu loát"],
  );
  // A standalone exercise has no Lĩnh vực: the generic format badge.
  assert.equal(resolveFormatTag({ id: 22, title: "Trao đổi", difficulty: "BASIC" }), "LUYỆN NÓI");
});

test("Difficulty Filter: matches single and composite/hybrid difficulty tags accurately", () => {
  // 1. ALL matches anything
  assert.equal(matchesDifficulty("Cơ bản", "ALL"), true);
  assert.equal(matchesDifficulty("Nâng cao", "ALL"), true);
  assert.equal(matchesDifficulty("ADVANCED", "ALL"), true);
  assert.equal(matchesDifficulty("", "ALL"), true);

  // 2. BASIC matches 'Cơ bản', 'basic', 'beginner'
  assert.equal(matchesDifficulty("Cơ bản", "BASIC"), true);
  assert.equal(matchesDifficulty("BEGINNER", "BASIC"), true);
  assert.equal(matchesDifficulty("basic english", "BASIC"), true);
  assert.equal(matchesDifficulty("Trung cấp", "BASIC"), false);
  assert.equal(matchesDifficulty("Nâng cao", "BASIC"), false);

  // 3. INTERMEDIATE matches 'Trung cấp', 'intermediate'
  assert.equal(matchesDifficulty("Trung cấp", "INTERMEDIATE"), true);
  assert.equal(matchesDifficulty("INTERMEDIATE", "INTERMEDIATE"), true);
  assert.equal(matchesDifficulty("Cơ bản", "INTERMEDIATE"), false);
  assert.equal(matchesDifficulty("Nâng cao", "INTERMEDIATE"), false);

  // 4. ADVANCED matches 'Nâng cao', 'advanced'
  assert.equal(matchesDifficulty("Nâng cao", "ADVANCED"), true);
  assert.equal(matchesDifficulty("ADVANCED", "ADVANCED"), true);
  assert.equal(matchesDifficulty("Cơ bản", "ADVANCED"), false);
  assert.equal(matchesDifficulty("Trung cấp", "ADVANCED"), false);

  // 5. Composite / Hybrid difficulty tags (e.g. 'Cơ bản – Nâng cao', 'Cơ bản - Trung cấp')
  assert.equal(matchesDifficulty("Cơ bản – Nâng cao", "BASIC"), true);
  assert.equal(matchesDifficulty("Cơ bản – Nâng cao", "ADVANCED"), true);
  assert.equal(matchesDifficulty("Cơ bản – Nâng cao", "INTERMEDIATE"), false);

  assert.equal(matchesDifficulty("Cơ bản - Trung cấp", "BASIC"), true);
  assert.equal(matchesDifficulty("Cơ bản - Trung cấp", "INTERMEDIATE"), true);
  assert.equal(matchesDifficulty("Cơ bản - Trung cấp", "ADVANCED"), false);
});
test("Difficulty Badge: resolves semantic, expressive badge styling for pure and hybrid levels", () => {
  // 1. Pure Basic / Beginner
  const basicVn = resolveDifficultyBadge("Cơ bản");
  assert.equal(basicVn.label, "Cơ bản");
  assert.ok(basicVn.badgeClass.includes("emerald-50"));
  assert.ok(basicVn.dotClass.includes("emerald-500"));

  const basicEn = resolveDifficultyBadge("BEGINNER");
  assert.equal(basicEn.label, "Cơ bản");
  assert.ok(basicEn.badgeClass.includes("emerald-50"));

  // 2. Pure Intermediate
  const interVn = resolveDifficultyBadge("Trung cấp");
  assert.equal(interVn.label, "Trung cấp");
  assert.ok(interVn.badgeClass.includes("amber-50"));
  assert.ok(interVn.dotClass.includes("amber-500"));

  const interEn = resolveDifficultyBadge("INTERMEDIATE");
  assert.equal(interEn.label, "Trung cấp");
  assert.ok(interEn.badgeClass.includes("amber-50"));

  // 3. Pure Advanced
  const advVn = resolveDifficultyBadge("Nâng cao");
  assert.equal(advVn.label, "Nâng cao");
  assert.ok(advVn.badgeClass.includes("rose-50"));
  assert.ok(advVn.dotClass.includes("rose-500"));

  const advEn = resolveDifficultyBadge("ADVANCED");
  assert.equal(advEn.label, "Nâng cao");
  assert.ok(advEn.badgeClass.includes("rose-50"));

  // 4. Hybrid: Cơ bản – Trung cấp (Teal)
  const basicInter = resolveDifficultyBadge("Cơ bản – Trung cấp");
  assert.equal(basicInter.label, "Cơ bản – Trung cấp");
  assert.ok(basicInter.badgeClass.includes("teal-50"));
  assert.ok(basicInter.dotClass.includes("teal-500"));

  // 5. Hybrid: Trung cấp – Nâng cao (Orange)
  const interAdv = resolveDifficultyBadge("Trung cấp – Nâng cao");
  assert.equal(interAdv.label, "Trung cấp – Nâng cao");
  assert.ok(interAdv.badgeClass.includes("orange-50"));
  assert.ok(interAdv.dotClass.includes("orange-500"));

  // 6. Hybrid: Cơ bản – Nâng cao (Indigo)
  const fullRange = resolveDifficultyBadge("Cơ bản – Nâng cao");
  assert.equal(fullRange.label, "Cơ bản – Nâng cao");
  assert.ok(fullRange.badgeClass.includes("indigo-50"));
  assert.ok(fullRange.dotClass.includes("indigo-500"));

  // 7. Undefined / Empty fallback defaults to Cơ bản (Emerald)
  const fallback = resolveDifficultyBadge(undefined);
  assert.equal(fallback.label, "Cơ bản");
  assert.ok(fallback.badgeClass.includes("emerald-50"));
});

// Owner 2026-11-13: a set of free answers looked like a read-aloud one.
test("speakingSetKindLabel names the task from the exercises' task types", async () => {
  const { speakingSetKindLabel } = await import("./practiceCardLogic.ts");
  assert.equal(speakingSetKindLabel(Array(5).fill("RESPOND_TO_QUESTION")), "Trả lời câu hỏi (nói tự do)");
  assert.equal(speakingSetKindLabel(["READ_ALOUD", null]), "Đọc theo câu mẫu");
  assert.equal(speakingSetKindLabel(["READ_ALOUD", "EXPRESS_OPINION"]), "Tổng hợp: đọc mẫu và nói tự do");
  assert.equal(speakingSetKindLabel([]), null);
});

test("a set left half way opens its first question not yet recorded", () => {
  const set = [{ id: 1, isCompleted: true }, { id: 2 }, { id: 3, isCompleted: true }, { id: 4 }];
  assert.equal(resumeExerciseId(set), 2);
  // Nothing recorded, or everything: the first question.
  assert.equal(resumeExerciseId([{ id: 5 }, { id: 6 }]), 5);
  assert.equal(resumeExerciseId([{ id: 7, isCompleted: true }, { id: 8, isCompleted: true }]), 7);
});
