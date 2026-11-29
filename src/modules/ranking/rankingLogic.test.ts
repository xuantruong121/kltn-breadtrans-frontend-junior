import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { METRICS, emptyPlace, formatValue, hasPeriods, initials, leagueLine, podiumStyle, timeAgo, valueHeading } from "./rankingLogic.ts";

describe("values", () => {
  test("each metric reads its own way", () => {
    assert.equal(formatValue("xp", 27900), "27.900 XP");
    assert.equal(formatValue("streak", 233), "233 ngày");
    assert.equal(formatValue("referral", 3356), "3.356 bạn");
    assert.equal(valueHeading("referral"), "Đã mời");
  });
  test("study time reads in hours and minutes, from seconds", () => {
    assert.equal(formatValue("time", 0), "0 phút");
    assert.equal(formatValue("time", 2700), "45 phút");
    assert.equal(formatValue("time", 12000), "3 giờ 20 phút");
    assert.equal(formatValue("time", 7200), "2 giờ");
    assert.equal(valueHeading("time"), "Thời gian");
  });
  test("the tabs are XP, study time, streak and referrals, in that order", () => {
    assert.deepEqual(
      METRICS.map((m) => m.id),
      ["xp", "time", "streak", "referral"],
    );
    assert.equal(METRICS.find((m) => m.id === "time")?.label, "Thời gian");
  });
  test("the streak has no period", () => {
    assert.equal(hasPeriods("streak"), false);
    assert.equal(hasPeriods("xp"), true);
    assert.equal(hasPeriods("time"), true);
  });
});

describe("timeAgo", () => {
  const now = Date.parse("2026-11-08T12:00:00Z");
  test("seconds, minutes, hours, days", () => {
    assert.equal(timeAgo("2026-11-08T11:59:30Z", now), "vừa xong");
    assert.equal(timeAgo("2026-11-08T11:56:00Z", now), "4 phút trước");
    assert.equal(timeAgo("2026-11-08T09:00:00Z", now), "3 giờ trước");
    assert.equal(timeAgo("2026-11-05T12:00:00Z", now), "3 ngày trước");
  });
});

describe("initials", () => {
  test("first and last word, or the first two letters", () => {
    assert.equal(initials("Nguyễn Ngọc Tín"), "NT");
    assert.equal(initials("Chip"), "CH");
    assert.equal(initials("  "), "?");
  });
});

describe("leagueLine", () => {
  test("promotion, top tier, demotion", () => {
    assert.equal(
      leagueLine({ tier: "Vàng", xpToPromotion: 120, inDemotionZone: false, xpToLeaveDemotion: null }),
      "Hạng Vàng · cần thêm 120 XP để vào vùng lên hạng",
    );
    assert.equal(leagueLine({ tier: "Vàng", xpToPromotion: 0, inDemotionZone: false, xpToLeaveDemotion: null }), "Hạng Vàng · đang ở vùng lên hạng tuần này");
    assert.equal(leagueLine({ tier: "Kim Cương", xpToPromotion: null, inDemotionZone: false, xpToLeaveDemotion: null }), "Hạng Kim Cương · hạng cao nhất");
    assert.equal(
      leagueLine({ tier: "Bạc", xpToPromotion: 50, inDemotionZone: true, xpToLeaveDemotion: 1200 }),
      "Hạng Bạc · đang ở vùng xuống hạng, cần thêm 1.200 XP để thoát",
    );
    assert.equal(leagueLine(null), null);
  });
  test("an empty place says what is missing", () => {
    assert.equal(emptyPlace("xp", "week"), "Chưa có XP tuần này");
    assert.equal(emptyPlace("streak", "all"), "Chưa có chuỗi ngày học");
    assert.equal(emptyPlace("time", "today"), "Chưa học hôm nay");
    assert.equal(emptyPlace("time", "week"), "Chưa học tuần này");
    assert.equal(emptyPlace("time", "month"), "Chưa học tháng này");
    assert.equal(emptyPlace("time", "all"), "Chưa có thời gian học");
  });
});

describe("podiumStyle", () => {
  test("each place has its own word, size and medal colour", () => {
    const first = podiumStyle(1);
    const second = podiumStyle(2);
    const third = podiumStyle(3);

    assert.equal(first.word, "Hạng nhất");
    assert.equal(second.word, "Hạng nhì");
    assert.equal(third.word, "Hạng ba");

    assert.ok(first.avatar > second.avatar);
    assert.ok(first.avatar > third.avatar);
    assert.equal(second.avatar, third.avatar);

    assert.equal(new Set([first.medalFill, second.medalFill, third.medalFill]).size, 3);
  });

  test("the plinth is highest for first place and lowest for third", () => {
    const first = podiumStyle(1);
    const second = podiumStyle(2);
    const third = podiumStyle(3);

    assert.match(first.plinth, /^h-16 /);
    assert.match(second.plinth, /^h-12 /);
    assert.match(third.plinth, /^h-9 /);
    assert.equal(new Set([first.plinth, second.plinth, third.plinth]).size, 3);
  });
});
