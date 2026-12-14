import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveNotificationAction,
  getNotificationActionLabel,
} from "./notificationLogic.ts";
import { reportDayText, scoreDelta, weeklyReportWeek, weekFromSearch } from "./weeklyReport.ts";

const item = (type: string, url: string | null = null) => ({
  id: 1,
  userId: 10,
  type,
  title: "Tuần qua bạn luyện 9 bài",
  body: "Nội dung",
  url,
  isRead: false,
  createdAt: "2026-12-14T01:00:00.000Z",
});

test("a weekly report notification names its week, also an old one", () => {
  // Sent before this change: the URL still points at the dashboard card.
  assert.equal(weeklyReportWeek(item("weekly_report:2026-12-14", "/dashboard#week-plan")), "2026-12-14");
  assert.equal(weeklyReportWeek(item("weekly_report:2026-12-14")), "2026-12-14");
  assert.equal(weeklyReportWeek(item("weekly_report:soon")), null);
  assert.equal(weeklyReportWeek(item("system", "/notifications?report=2026-12-14")), null);
});

test("the new report URL keeps its action", () => {
  const notification = item("weekly_report:2026-12-14", "/notifications?report=2026-12-14");
  assert.equal(resolveNotificationAction(notification), "/notifications?report=2026-12-14");
  assert.equal(getNotificationActionLabel(notification), "Xem chi tiết");
  assert.equal(resolveNotificationAction(item("system", "/notifications?report=//x")), null);
  assert.equal(resolveNotificationAction(item("system", "/notifications?next=/x")), null);
});

test("the notifications page reads the week from its address", () => {
  assert.equal(weekFromSearch("?report=2026-12-14"), "2026-12-14");
  assert.equal(weekFromSearch("?report=abc"), null);
  assert.equal(weekFromSearch(""), null);
});

test("a score change is said in words, and only with both weeks", () => {
  assert.equal(scoreDelta(92, 67), "tăng 25 điểm");
  assert.equal(scoreDelta(60, 70), "giảm 10 điểm");
  assert.equal(scoreDelta(70, 70), "bằng tuần trước");
  assert.equal(scoreDelta(70, null), null);
  assert.equal(scoreDelta(null, 70), null);
});

test("an item day reads as weekday and date in Vietnam", () => {
  // 17:30 UTC on Sunday is already Monday in Vietnam.
  assert.equal(reportDayText("2026-12-06T17:30:00.000Z"), "T2 07/12");
  assert.equal(reportDayText("2026-12-13T03:00:00.000Z"), "CN 13/12");
});
