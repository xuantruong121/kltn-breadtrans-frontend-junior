import test from "node:test";
import assert from "node:assert/strict";
import {
  computeListeningCardStatus,
  matchesListeningDifficulty,
  resolveListeningFormatTag,
  resolveListeningPedagogicalDescription,
  resolveListeningSkillTags,
  resolveCefrBadge,
  resolveListeningFormatTheme,
  listeningFormatIcon,
  resolveAudioAccentTag,
} from "./listeningCardLogic.ts";
import type { ListeningPracticeCatalogItem } from "@/lib/api/services/quiz.service";

test("Listening Card State Machine: accurately detects COMPLETED state", () => {
  const status = computeListeningCardStatus({
    isAuthenticated: true,
    isCompleted: true,
  });
  assert.equal(status, "COMPLETED");
});

test("Listening Card State Machine: spotlight does not imply learner progress", () => {
  const status = computeListeningCardStatus({
    isAuthenticated: true,
    isCompleted: false,
    isSpotlight: true,
  });
  assert.equal(status, "NOT_STARTED");
});

test("Listening Card State Machine: accurately detects NOT_STARTED state", () => {
  const status = computeListeningCardStatus({
    isAuthenticated: true,
    isCompleted: false,
    isSpotlight: false,
  });
  assert.equal(status, "NOT_STARTED");
});

test("Listening Card State Machine: accurately detects LOCKED state for unauthenticated guests", () => {
  const status = computeListeningCardStatus({
    isAuthenticated: false,
    isCompleted: false,
  });
  assert.equal(status, "LOCKED");
});

test("Listening Format Tag: resolves topic format accurately", () => {
  const dictationItem: ListeningPracticeCatalogItem = {
    id: 1,
    title: "Chép chính tả hội thoại công sở",
    description: null,
    mode: "DICTATION",
  };
  assert.equal(resolveListeningFormatTag(dictationItem), "Nghe chép");

  const part1Item: ListeningPracticeCatalogItem = {
    id: 2,
    title: "TOEIC Part 1 — Mô tả tranh văn phòng",
    description: null,
    mode: "COMPREHENSION",
  };
  assert.equal(resolveListeningFormatTag(part1Item), "Mô tả tranh");

  const part2Item: ListeningPracticeCatalogItem = {
    id: 3,
    title: "TOEIC Part 2 — Hỏi đáp thông tin lịch trình",
    description: null,
    mode: "COMPREHENSION",
  };
  assert.equal(resolveListeningFormatTag(part2Item), "Hỏi - Đáp");

  const part3Item: ListeningPracticeCatalogItem = {
    id: 4,
    title: "TOEIC Part 3 — Hội thoại đặt phòng khách sạn",
    description: null,
    mode: "DIALOGUE",
  };
  assert.equal(resolveListeningFormatTag(part3Item), "Hội thoại ngắn");

  const part4Item: ListeningPracticeCatalogItem = {
    id: 5,
    title: "TOEIC Part 4 — Bài nói chuyện thông báo sân bay",
    description: null,
    mode: "COMPREHENSION",
  };
  assert.equal(resolveListeningFormatTag(part4Item), "Bài nói chuyện");
});

test("Listening description is the quiz's own or nothing; tags never leak it", () => {
  const rawTranscript = "The flight to Chicago is delayed by thirty minutes due to weather.";
  const item: ListeningPracticeCatalogItem = {
    id: 6,
    title: "TOEIC Part 4 — Airport Announcement",
    description: " Nghe thông báo ở sân bay. ",
    mode: "COMPREHENSION",
    accents: ["US"],
  };

  assert.equal(resolveListeningPedagogicalDescription(item), "Nghe thông báo ở sân bay.");
  assert.equal(resolveListeningPedagogicalDescription({ ...item, description: null }), "");
  assert.equal(rawTranscript.length > 0, true);

  const tags = resolveListeningSkillTags(item);
  assert.ok(tags.length >= 1 && tags.length <= 2);
  assert.equal(tags.includes("Chicago"), false);
});

test("Listening Difficulty Matching: accommodates composite & CEFR levels", () => {
  assert.equal(matchesListeningDifficulty("A1 - A2", "BASIC"), true);
  assert.equal(matchesListeningDifficulty("B1 Intermediate", "INTERMEDIATE"), true);
  assert.equal(matchesListeningDifficulty("C1 Advanced", "ADVANCED"), true);
  assert.equal(matchesListeningDifficulty("C1 Advanced", "BASIC"), false);
});

test("CEFR Badging: maps standardized colorways to A1/A2, B1/B2, C1", () => {
  const a1 = resolveCefrBadge(["A1"]);
  assert.equal(a1.code, "A1 / A2");
  assert.ok(a1.badgeClass.includes("text-emerald-800"));

  const b2 = resolveCefrBadge(["B2"]);
  assert.equal(b2.code, "B2");
  assert.ok(b2.badgeClass.includes("text-amber-800"));

  const c1 = resolveCefrBadge(["C1"]);
  assert.equal(c1.code, "C1");
  assert.ok(c1.badgeClass.includes("text-rose-800"));
});

test("Format Themed Accents: maps sky, indigo, and emerald themes to formats", () => {
  const dictation = resolveListeningFormatTheme("Nghe chép");
  assert.equal(dictation.themeName, "indigo");
  assert.ok(dictation.hoverBorderClass.includes("indigo-300"));

  const conversation = resolveListeningFormatTheme("Hội thoại ngắn");
  assert.equal(conversation.themeName, "emerald");
  assert.ok(conversation.hoverBorderClass.includes("emerald-300"));

  const comprehension = resolveListeningFormatTheme("Nghe hiểu");
  assert.equal(comprehension.themeName, "sky");
  assert.ok(comprehension.hoverBorderClass.includes("sky-300"));
});

test("Pedagogical Context Metadata: resolves speaker context and audio accents", () => {
  const dialogueItem: ListeningPracticeCatalogItem = {
    id: 10,
    title: "Part 3 Dialogue",
    description: null,
    mode: "DIALOGUE",
  };
  assert.equal(listeningFormatIcon(resolveListeningFormatTag(dialogueItem)), "dialogue");

  const talkItem: ListeningPracticeCatalogItem = {
    id: 11,
    title: "Part 4 Talk",
    description: null,
    mode: "COMPREHENSION",
  };
  assert.equal(listeningFormatIcon(resolveListeningFormatTag(talkItem)), "talk");
  assert.equal(listeningFormatIcon("Nghe chép"), null);

  const ukItem: ListeningPracticeCatalogItem = {
    id: 12,
    title: "BBC British News",
    description: null,
    mode: "COMPREHENSION",
    accents: ["UK"],
  };
  const accent = resolveAudioAccentTag(ukItem);
  assert.equal(accent.flag, "🇬🇧");
  assert.equal(accent.label, "UK English");
});
