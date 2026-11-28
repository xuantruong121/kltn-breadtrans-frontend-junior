import { strict as assert } from "node:assert";
import test from "node:test";
import {
  buildWeeklyActivity,
  groupRecentActivities,
  getSkillDisplayMetrics,
  getLearnerMilestones,
  formatFriendlyDate,
} from "./learningProgressLogic.ts";
import type { SkillProgressSummary, LearningActivity } from "@/lib/api/services/user.service";

test("formatFriendlyDate handles today, yesterday, and formatted dates", () => {
  const now = new Date();
  assert.equal(formatFriendlyDate(now.toISOString()), "Hôm nay");

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  assert.equal(formatFriendlyDate(yesterday.toISOString()), "Hôm qua");

  assert.equal(formatFriendlyDate(null), "Chưa học");
  assert.equal(formatFriendlyDate(""), "Chưa học");
});

const WEEK = [
  { dayKey: "2026-10-16", count: 0 },
  { dayKey: "2026-10-17", count: 0 },
  { dayKey: "2026-10-18", count: 0 },
  { dayKey: "2026-10-19", count: 0 },
  { dayKey: "2026-10-20", count: 1 },
  { dayKey: "2026-10-21", count: 0 },
  { dayKey: "2026-10-22", count: 2 },
];

test("buildWeeklyActivity builds 7 days from the server's counts and tallies active days", () => {
  const weekly = buildWeeklyActivity(WEEK);
  assert.equal(weekly.days.length, 7);
  assert.equal(weekly.activeDaysCount, 2); // 2026-10-20 and 2026-10-22
  assert.equal(weekly.totalActivitiesThisWeek, 3);
  assert.equal(weekly.days[6].count, 2); // today (Oct 22)
  assert.equal(weekly.days[6].isActive, true);
  assert.equal(weekly.days[5].isActive, false);
  assert.equal(weekly.days[5].percentage, 6);
  assert.equal(weekly.days[6].percentage, 100);
});

test("buildWeeklyActivity labels each day with the weekday of its own date", () => {
  const weekly = buildWeeklyActivity(WEEK);
  // 22/10/2026 is a Thursday, 16/10/2026 a Friday.
  assert.deepEqual(
    weekly.days.map((d) => d.dayLabel),
    ["T6", "T7", "CN", "T2", "T3", "T4", "T5"],
  );
});

test("buildWeeklyActivity counts what the server counted, however many rows that is", () => {
  // The old strip counted the rows of one page (at most 50); the server counts them all.
  const weekly = buildWeeklyActivity([...WEEK.slice(0, 6), { dayKey: "2026-10-22", count: 180 }]);
  assert.equal(weekly.days[6].count, 180);
  assert.equal(weekly.totalActivitiesThisWeek, 181);
  assert.deepEqual(buildWeeklyActivity([]).days, []);
});

test("groupRecentActivities groups same-day vocab entries and hides technical names", () => {
  const activities: LearningActivity[] = [
    {
      id: 10,
      type: "VOCAB_LEARNED",
      title: "Học từ vựng",
      detail: "Từ: Horizon",
      score: null,
      durationSec: 10,
      occurredAt: "2026-10-22T08:00:00Z",
    },
    {
      id: 11,
      type: "VOCAB_LEARNED",
      title: "Học từ vựng",
      detail: "Từ: Paradigm",
      score: null,
      durationSec: 10,
      occurredAt: "2026-10-22T08:05:00Z",
    },
    {
      id: 12,
      type: "VOCAB_LEARNED",
      title: "Học từ vựng",
      detail: "Từ: Velocity",
      score: null,
      durationSec: 10,
      occurredAt: "2026-10-22T08:10:00Z",
    },
    {
      id: 13,
      type: "DIAGNOSTIC",
      title: "Entry Diagnostic v2",
      detail: "Bài đánh giá đầu vào",
      score: 85,
      durationSec: 600,
      occurredAt: "2026-10-21T10:00:00Z",
    },
  ];

  const grouped = groupRecentActivities(activities);
  assert.equal(grouped.length, 2);

  // Group 1: 3 vocab items
  assert.equal(grouped[0].title, "Học từ vựng");
  assert.equal(grouped[0].count, 3);
  assert.equal(grouped[0].detail, "Đã ghi nhớ 3 từ vựng mới");

  // Group 2: Diagnostic with sanitized title
  assert.equal(grouped[1].title, "Đánh giá đầu vào");
  assert.equal(grouped[1].count, 1);
  assert.equal(grouped[1].detail.includes("85%"), true);
});

test("groupRecentActivities does not merge unrelated exercises and hides technical runtime names", () => {
  const grouped = groupRecentActivities([
    {
      id: 20,
      type: "TOEIC_ATTEMPT",
      title: "TOEIC_ATTEMPT",
      detail: null,
      score: 70,
      durationSec: null,
      occurredAt: "2026-10-22T08:00:00.000Z",
    },
    {
      id: 21,
      type: "GRAMMAR",
      title: "GRAMMAR_ATTEMPT",
      detail: null,
      score: null,
      durationSec: null,
      occurredAt: "2026-10-22T09:00:00.000Z",
    },
  ]);

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].title, "Luyện đề TOEIC");
  assert.equal(grouped[1].title, "Hoạt động học tập");
});

test("getSkillDisplayMetrics solves 0/13 = 0% Speaking contradiction", () => {
  const speakingSkill: SkillProgressSummary = {
    skill: "SPEAKING",
    title: "Speaking",
    categoryLabel: "Nói và phát âm",
    totalItems: 13,
    completedItems: 0,
    progressPercent: 0,
    levelRange: "A1 - C1",
    badge: "Phản hồi",
    unitLabel: "bài luyện",
    totalExercises: 67,
    completedExercises: 3,
    completedAttempts: 3,
    normalizedScore: 60,
    recentAverage: 60,
    trend: "STABLE",
    statusLabel: "Cần luyện thêm",
    hasEnoughData: true,
  };

  const metrics = getSkillDisplayMetrics(speakingSkill);

  // Should NOT display 0/13 or 0% when 3 exercises are completed
  assert.equal(metrics.primaryValue, "3/67 phần luyện");
  assert.equal(metrics.primarySub, "Đã bắt đầu luyện tập");
  assert.equal(metrics.percent > 0, true);
  assert.equal(metrics.scoreText, "60% điểm trung bình");
  assert.equal(metrics.ctaLabel, "Luyện nói");
  assert.equal(metrics.ctaHref, "/speaking");
});

test("getSkillDisplayMetrics distinguishes no data from zero score", () => {
  const noDataSkill: SkillProgressSummary = {
    skill: "WRITING",
    title: "Writing",
    categoryLabel: "Viết",
    totalItems: 10,
    completedItems: 0,
    progressPercent: 0,
    levelRange: "A1 - C1",
    badge: "AI phản hồi",
    unitLabel: "đề bài",
    completedAttempts: 0,
    normalizedScore: null,
    hasEnoughData: false,
  };

  const metrics = getSkillDisplayMetrics(noDataSkill);
  assert.equal(metrics.scoreText, "Chưa đủ dữ liệu");
  assert.equal(metrics.hasScore, false);
  assert.equal(metrics.statusLabel, "Chưa đủ dữ liệu");
  assert.equal(metrics.statusColor, "slate");
});

test("getSkillDisplayMetrics keeps no-data, zero-completion, and zero-score distinct", () => {
  const noData = getSkillDisplayMetrics({
    skill: "WRITING",
    title: "Writing",
    categoryLabel: "Viết",
    totalItems: 0,
    completedItems: 0,
    progressPercent: 0,
    levelRange: "A1 - C1",
    badge: "AI phản hồi",
    unitLabel: "đề bài",
    completedAttempts: 0,
    normalizedScore: null,
    hasEnoughData: false,
  });
  const zeroCompletion = getSkillDisplayMetrics({
    skill: "WRITING",
    title: "Writing",
    categoryLabel: "Viết",
    totalItems: 8,
    completedItems: 0,
    progressPercent: 0,
    levelRange: "A1 - C1",
    badge: "AI phản hồi",
    unitLabel: "đề bài",
    completedAttempts: 0,
    normalizedScore: null,
    hasEnoughData: false,
  });
  const zeroScore = getSkillDisplayMetrics({
    skill: "WRITING",
    title: "Writing",
    categoryLabel: "Viết",
    totalItems: 8,
    completedItems: 1,
    progressPercent: 13,
    levelRange: "A1 - C1",
    badge: "AI phản hồi",
    unitLabel: "đề bài",
    completedAttempts: 1,
    normalizedScore: 0,
    hasEnoughData: true,
  });

  assert.equal(noData.primaryValue, "Chưa có bài");
  assert.equal(zeroCompletion.primaryValue, "0/8 đề bài");
  assert.equal(zeroCompletion.primarySub, "Chưa bắt đầu luyện");
  assert.equal(zeroScore.scoreText, "0% điểm trung bình");
  assert.notEqual(noData.primaryValue, zeroCompletion.primaryValue);
  assert.notEqual(zeroCompletion.scoreText, zeroScore.scoreText);
});

test("getLearnerMilestones extracts real milestones without fake gamification", () => {
  const milestones = getLearnerMilestones(
    {
      streakCount: 5,
      streakFreezes: 0,
      totalBanhRan: 100,
      quizAccuracy: 80,
      speakingAccuracy: 75,
      totalPoints: 500,
      weeklyExp: 200,
      tier: "SILVER",
      masteredVocabCount: 39,
      totalQuizzesDone: 15,
      totalToeicTestsDone: 2,
    },
    12,
  );

  assert.equal(milestones.length, 3);
  assert.equal(milestones[0].title, "39 Từ vựng đã nhớ");
  assert.equal(milestones[1].title, "5 Ngày học liên tiếp");
  assert.equal(milestones[2].title, "2 Lượt thi TOEIC");
});

test("groupRecentActivities shows the stored exercise name, never an internal label", () => {
  const grouped = groupRecentActivities([
    {
      id: 30,
      type: "LISTENING_PRACTICE_COMPLETED",
      title: "Nghe chép A2 — Du lịch và chỉ đường",
      detail: "18/20 câu đúng",
      score: 90,
      durationSec: null,
      occurredAt: "2026-10-28T08:00:00.000Z",
    },
    {
      id: 31,
      type: "WRITING_PRACTICE_COMPLETED",
      title: "Writing A2 — Messages & Simple Emails — Câu 1/5",
      detail: "9/10 điểm",
      score: 90,
      durationSec: null,
      occurredAt: "2026-10-28T07:00:00.000Z",
    },
    {
      id: 32,
      type: "DIAGNOSTIC",
      title: "Entry Diagnostic v2",
      detail: null,
      score: 70,
      durationSec: null,
      occurredAt: "2026-10-27T07:00:00.000Z",
    },
    {
      id: 33,
      type: "TOEIC_ATTEMPT",
      title: "TOEIC_ATTEMPT",
      detail: null,
      score: 60,
      durationSec: null,
      occurredAt: "2026-10-26T07:00:00.000Z",
    },
  ]);
  assert.equal(grouped[0].title, "Luyện nghe hiểu");
  assert.equal(grouped[0].subject, "Du lịch và chỉ đường");
  assert.equal(grouped[1].subject, "Messages & Simple Emails — Câu 1/5");
  assert.equal(grouped[2].subject, undefined);
  assert.equal(grouped[3].subject, undefined);
});

test("groupRecentActivities shows the catalog's Vietnamese title for a practice quiz", () => {
  const grouped = groupRecentActivities([
    {
      id: 40,
      type: "LISTENING_PRACTICE_COMPLETED",
      title: "Nghe chép A2 — Du lịch và chỉ đường",
      detail: "18/20 câu đúng",
      score: 90,
      durationSec: null,
      quizId: 24,
      occurredAt: "2026-10-28T08:00:00.000Z",
    },
    {
      id: 41,
      type: "WRITING_PRACTICE_COMPLETED",
      title: "Writing B1 — Professional Email — Câu 2/5",
      detail: "9/10 điểm",
      score: 90,
      durationSec: null,
      quizId: 4,
      occurredAt: "2026-10-28T07:00:00.000Z",
    },
  ]);
  assert.equal(grouped[0].subject, "Nghe chép: du lịch và chỉ đường");
  assert.equal(grouped[1].subject, "Viết email công việc · Câu 2/5");
});

test("groupRecentActivities groups by the server's learner day, not by the UTC date of the stamp", () => {
  const vocab = (id: number, occurredAt: string, dayKey?: string): LearningActivity => ({
    id,
    type: "VOCAB",
    title: "Học từ vựng",
    detail: "word",
    score: null,
    durationSec: null,
    occurredAt,
    dayKey,
  });
  // 00:00:30 on 28/11 in Vietnam is still learner day 27/11: the same day as the 22:00 row.
  const sameLearnerDay = groupRecentActivities([
    vocab(2, "2026-11-27T17:00:30.000Z", "2026-11-27"),
    vocab(1, "2026-11-27T15:00:00.000Z", "2026-11-27"),
  ]);
  assert.equal(sameLearnerDay.length, 1);
  assert.equal(sameLearnerDay[0].count, 2);
  // Two rows on the same UTC date but in different learner days stay apart.
  const differentLearnerDay = groupRecentActivities([
    vocab(4, "2026-11-27T17:30:00.000Z", "2026-11-28"),
    vocab(3, "2026-11-27T10:00:00.000Z", "2026-11-27"),
  ]);
  assert.equal(differentLearnerDay.length, 2);
});

test("groupRecentActivities never merges rows of different learner days that a page holds", () => {
  const rows: LearningActivity[] = [28, 27, 26].flatMap((day, di) =>
    [1, 2].map((n) => ({
      id: di * 10 + n,
      type: "VOCAB",
      title: "Học từ vựng",
      detail: "w",
      score: null,
      durationSec: null,
      occurredAt: `2026-11-${day}T0${n}:00:00.000Z`,
      dayKey: `2026-11-${day}`,
    })),
  );
  const grouped = groupRecentActivities(rows);
  assert.deepEqual(
    grouped.map((g) => g.count),
    [2, 2, 2],
  );
});
