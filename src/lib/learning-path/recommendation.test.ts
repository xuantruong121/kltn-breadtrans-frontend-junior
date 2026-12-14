import test from "node:test";
import assert from "node:assert/strict";
import {
  balanceText,
  doingLine,
  doneLine,
  type TodayResult,
  estimateText,
  filterBySkill,
  frameStatus,
  lockLabel,
  nextTodayItem,
  nudgeReason,
  otherSuggestions,
  progressLine,
  remainingMinutes,
  skillsWithItems,
  visibleReasons,
  weekPercent,
  type RecommendationItem,
  type TodaySlot,
} from "./recommendation.ts";

test("lock badges name the reason; open items have none", () => {
  assert.equal(lockLabel("OPEN"), null);
  assert.equal(lockLabel("LOCKED_LEVEL"), "Chưa mở mức");
  assert.equal(lockLabel("LOCKED_PLAN", "PLUS"), "Cần gói Plus");
  assert.equal(lockLabel("LOCKED_PLAN", "PRO"), "Cần gói Pro");
});

test("reasons drop the lock line and keep at most two", () => {
  assert.deepEqual(
    visibleReasons({ reasons: ["Vừa sức mức Cơ bản của bạn", "Chủ đề Công nghệ thông tin", "Ôn lại bài chưa đạt", "Cần gói Plus hoặc Pro"] }),
    ["Vừa sức mức Cơ bản của bạn", "Chủ đề Công nghệ thông tin"],
  );
});

// ---- Today's frame: one item per skill (thesis supervisor 2026-11-26)
const item = (minutes: number, status: RecommendationItem["status"] = "OPEN") =>
  ({ minutes, status }) as RecommendationItem;
const slot = (over: Partial<TodaySlot>): TodaySlot => ({
  skill: "LISTENING",
  state: "TODO",
  item: item(10),
  done: null,
  nudged: false,
  ...over,
});

test("the corner counts the open items still to do, then says the day is done", () => {
  const slots = [
    slot({ skill: "LISTENING", state: "DONE", done: { items: 1, scorePercent: 80 } }),
    slot({ skill: "READING", item: item(10) }),
    slot({ skill: "SPEAKING", item: item(10, "LOCKED_PLAN") }),
    slot({ skill: "WRITING", item: item(15) }),
  ];
  assert.equal(remainingMinutes(slots), 25);
  assert.equal(frameStatus(slots), "Còn khoảng 25 phút");
  const done = slots.map((s) =>
    s.skill === "SPEAKING" ? slot({ skill: "SPEAKING", state: "EMPTY", item: null }) : slot({ ...s, state: "DONE" }),
  );
  assert.equal(frameStatus(done), "Đã xong 3 kỹ năng hôm nay");
});

test("a done slot says how it went", () => {
  const line = (result: TodayResult | null, items = 1) => doneLine({ items, scorePercent: 80, result });
  assert.equal(line({ kind: "CORRECT", correct: 4, total: 5 }), "Đã làm hôm nay · đúng 4/5 câu");
  assert.equal(line({ kind: "AI", score: 3, max: 10 }), "Đã làm hôm nay · AI chấm 3/10 điểm");
  assert.equal(line({ kind: "AI", score: 8.4, max: 10 }), "Đã làm hôm nay · AI chấm 8,4/10 điểm");
  assert.equal(line({ kind: "AVERAGE", tasks: 5, score: 7 }), "Đã làm hôm nay · 5 câu · điểm trung bình 7/10");
  assert.equal(
    line({ kind: "CORRECT", correct: 3, total: 5 }, 2),
    "Đã làm 2 bài hôm nay · bài gần nhất: đúng 3/5 câu",
  );
  assert.equal(line(null), "Đã làm hôm nay");
  assert.equal(line(null, 2), "Đã làm 2 bài hôm nay");
  // A backend from before 2026-12-14 sends no result: no bare percent either.
  assert.equal(doneLine({ items: 1, scorePercent: 80 }), "Đã làm hôm nay");
  assert.equal(doneLine(null), "Đã làm hôm nay");
});

test("the balance nudge names the busy skill and the ones to try", () => {
  assert.equal(nudgeReason("SPEAKING"), "Bạn chưa luyện Nói hôm nay");
  assert.equal(
    balanceText({ skill: "LISTENING", minutes: 25, items: 0, suggest: ["SPEAKING", "WRITING"] }),
    "Hôm nay bạn đã luyện Nghe 25 phút. Thử thêm Nói và Viết để các kỹ năng đi đều nhau.",
  );
  assert.equal(
    balanceText({ skill: "READING", minutes: 12, items: 3, suggest: ["LISTENING", "SPEAKING", "WRITING"] }),
    "Hôm nay bạn đã luyện Đọc 12 phút, 3 bài. Thử thêm Nghe, Nói và Viết để các kỹ năng đi đều nhau.",
  );
  assert.equal(
    balanceText({ skill: "READING", minutes: 0, items: 3, suggest: ["WRITING"] }),
    "Hôm nay bạn đã luyện Đọc 3 bài. Thử thêm Viết để các kỹ năng đi đều nhau.",
  );
});

test("the skill filter keeps only that skill; ALL keeps everything", () => {
  const items = [{ skill: "READING" as const }, { skill: "WRITING" as const }, { skill: "READING" as const }];
  assert.equal(filterBySkill(items, "ALL").length, 3);
  assert.equal(filterBySkill(items, "READING").length, 2);
  assert.equal(filterBySkill(items, "SPEAKING").length, 0);
});

test("filter chips list only skills that have items, in the given order", () => {
  const items = [{ skill: "WRITING" as const }, { skill: "LISTENING" as const }];
  assert.deepEqual(skillsWithItems(items, ["LISTENING", "READING", "SPEAKING", "WRITING"]), ["LISTENING", "WRITING"]);
});

test("suggestions skip the authored links and put open items first", () => {
  const items = [
    { route: "/speaking/1", status: "LOCKED_PLAN" as const },
    { route: "/speaking/2", status: "OPEN" as const },
    { route: "/speaking/3", status: "OPEN" as const },
  ];
  assert.deepEqual(otherSuggestions(items, ["/speaking/3"], 4).map((i) => i.route), ["/speaking/2", "/speaking/1"]);
  assert.equal(otherSuggestions(items, [], 1).length, 1);
});

test("the week bar is capped at 100", () => {
  assert.equal(weekPercent(1, 4), 25);
  assert.equal(weekPercent(9, 4), 100);
  assert.equal(weekPercent(1, 0), 0);
});

test("the estimate says it is an estimate and what a late target needs", () => {
  const date = (iso: string) => iso;
  const base = { items: 3, days: 2, date: "D", targetDate: null, onTrack: null, minutesNeeded: null };
  assert.match(estimateText(base, date), /ước tính khoảng 2 ngày/);
  assert.match(estimateText({ ...base, onTrack: true }, date), /Kịp ngày mục tiêu/);
  // The line names the day the learner set, so they know what "kịp" refers to.
  const withDay = { ...base, targetDate: "2026-12-20T00:00:00.000Z" };
  assert.match(estimateText({ ...withDay, onTrack: true }, date), /Kịp ngày mục tiêu 20\/12\/2026 của bạn\./);
  assert.match(
    estimateText({ ...withDay, onTrack: false, minutesNeeded: 20 }, date),
    /Để kịp ngày mục tiêu 20\/12\/2026, cần khoảng 20 phút mỗi ngày\./,
  );
  assert.match(estimateText({ ...base, onTrack: false, minutesNeeded: 20 }, date), /khoảng 20 phút mỗi ngày/);
  assert.match(estimateText({ ...base, onTrack: false }, date), /đã qua/);
  assert.match(estimateText({ ...base, items: 0 }, date), /đủ số bài/);
});

test("a progress line shows a trend only when there is one", () => {
  const row = { skill: "READING" as const, attempts: 6, average: 72, trend: 8, startLevel: null, currentLevel: "BASIC" as const, levelsGained: 0 };
  assert.equal(progressLine(row), "6 bài, trung bình 72%, tăng 8 điểm gần đây");
  assert.equal(progressLine({ ...row, trend: -5 }), "6 bài, trung bình 72%, giảm 5 điểm gần đây");
  assert.equal(progressLine({ ...row, trend: null }), "6 bài, trung bình 72%");
  assert.equal(progressLine({ ...row, attempts: 0, average: null }), "Chưa có bài nào");
});

test("the continue card takes the next open item of the frame, a nudged skill first", () => {
  const make = (skill: TodaySlot["skill"], title: string, over: Partial<TodaySlot> = {}, status: RecommendationItem["status"] = "OPEN"): TodaySlot => ({
    skill,
    state: "TODO",
    item: { title, status, skill, reasons: ["Vừa sức mức Cơ bản của bạn"] } as RecommendationItem,
    done: null,
    nudged: false,
    ...over,
  });
  const done = make("LISTENING", "Nghe đã xong", { state: "DONE" });
  const locked = make("READING", "Đọc khoá", {}, "LOCKED_PLAN");
  const empty = make("SPEAKING", "Nói trống", { state: "EMPTY", item: null });
  const writing = make("WRITING", "Viết tranh");
  const speaking = make("SPEAKING", "Nói bộ 1");
  assert.equal(nextTodayItem({ slots: [done, locked, empty, writing] })?.title, "Viết tranh");
  assert.equal(nextTodayItem({ slots: [writing, { ...speaking, nudged: true }] })?.title, "Nói bộ 1");
  assert.equal(nextTodayItem({ slots: [done, locked, empty] }), null);
  assert.equal(nextTodayItem({ slots: [] }), null);
  assert.equal(nextTodayItem(undefined), null);
});

test("an exercise left half way says how far it is", () => {
  assert.equal(doingLine({ answered: 2, total: 5 }), "Đang làm 2/5 câu");
});
