import test from "node:test";
import assert from "node:assert/strict";
import {
  activeNudges,
  hourInVietnam,
  NUDGES_SEEN_KEY,
  parseSeen,
  pickNudge,
  recordSeen,
  STREAK_REMINDER_HOUR,
  type PetNudgeInput,
  hungerLine,
  petLineShown,
  panelNudge,
  feedReply,
  feedReplyInput,
  type FeedReplyInput,
} from "./dialogueLogic.ts";

const quest = (title: string, isCompleted: boolean) => ({
  title,
  isCompleted,
  actionLabel: "Bắt đầu",
  actionUrl: `/${title}`,
});

const base: PetNudgeInput = {
  petName: "Cú Mèo Thông Thái",
  satietyState: "NORMAL",
  balance: 50,
  feedCost: 10,
  streak: 4,
  hourVN: 10,
  activitiesCount: 0,
  quests: [quest("nghe", false), quest("doc", false), quest("viet", false)],
};

test("a fed pet with nothing done has nothing to say before the evening", () => {
  assert.deepEqual(activeNudges(base), []);
});

test("a hungry pet asks to be fed and offers the feed button when the learner can pay", () => {
  const [n] = activeNudges({ ...base, satietyState: "HUNGRY" });
  assert.equal(n.key, "hungry:HUNGRY");
  assert.equal(n.header, "Cú Mèo Thông Thái · Đang đói");
  assert.deepEqual(n.action, { type: "feed", label: "Cho ăn (10 Bánh Mì)" });
});

test("a hungry pet the learner cannot pay for points to the next quest and says how much is missing", () => {
  const [n] = activeNudges({ ...base, satietyState: "VERY_HUNGRY", balance: 4, feedCost: 20 });
  assert.equal(n.key, "hungry:VERY_HUNGRY");
  assert.match(n.text, /sức khỏe/);
  assert.match(n.text, /thiếu 16 Bánh Mì/);
  assert.deepEqual(n.action, { type: "link", label: "Bắt đầu", url: "/nghe" });
});

test("the streak reminder waits for the evening and stays quiet once the learner has studied", () => {
  const evening = { ...base, hourVN: STREAK_REMINDER_HOUR };
  assert.equal(activeNudges({ ...base, hourVN: STREAK_REMINDER_HOUR - 1 }).length, 0);
  const [n] = activeNudges(evening);
  assert.equal(n.key, "streak-risk");
  assert.match(n.text, /chuỗi 4 ngày/);
  assert.equal(activeNudges({ ...evening, activitiesCount: 1 }).length, 0);
  assert.equal(activeNudges({ ...evening, streak: 0 }).length, 0);
});

test("quest progress counts quests, names the next one, and congratulates when all are done", () => {
  const [some] = activeNudges({ ...base, quests: [quest("nghe", true), quest("doc", false), quest("viet", false)] });
  assert.equal(some.key, "quests:1");
  assert.equal(some.text, "Xong 1/3 nhiệm vụ hôm nay rồi. Còn: doc.");
  const [all] = activeNudges({ ...base, quests: [quest("nghe", true), quest("doc", true)] });
  assert.equal(all.key, "quests:done");
  assert.equal(all.action, undefined);
});

test("hunger comes before the streak, the streak before quests", () => {
  const nudges = activeNudges({ ...base, satietyState: "HUNGRY", hourVN: 20 });
  assert.deepEqual(
    nudges.map((n) => n.kind),
    ["HUNGRY", "STREAK"],
  );
});

test("pickNudge skips what was already said today", () => {
  const nudges = activeNudges({ ...base, satietyState: "HUNGRY", hourVN: 20 });
  assert.equal(pickNudge(nudges, [])?.key, "hungry:HUNGRY");
  assert.equal(pickNudge(nudges, ["hungry:HUNGRY"])?.key, "streak-risk");
  assert.equal(pickNudge(nudges, ["hungry:HUNGRY", "streak-risk"]), null);
});

test("what was said is kept per learner and per day, and bad storage reads as nothing said", () => {
  const raw = recordSeen(null, "7", "2026-11-09", ["hungry:HUNGRY"]);
  assert.deepEqual(parseSeen(raw, "7", "2026-11-09"), ["hungry:HUNGRY"]);
  assert.deepEqual(parseSeen(raw, "7", "2026-11-10"), []);
  assert.deepEqual(parseSeen(raw, "8", "2026-11-09"), []);
  assert.deepEqual(parseSeen("{not json", "7", "2026-11-09"), []);
  const again = recordSeen(raw, "7", "2026-11-09", ["hungry:HUNGRY", "quests:1"]);
  assert.deepEqual(parseSeen(again, "7", "2026-11-09"), ["hungry:HUNGRY", "quests:1"]);
  assert.equal(NUDGES_SEEN_KEY, "breadtrans.pet.nudges");
});

test("no line hard-codes a pet name, uses emoji, or sends everyone to listening", () => {
  const all = [
    ...activeNudges({ ...base, satietyState: "HUNGRY", hourVN: 20 }),
    ...activeNudges({ ...base, satietyState: "VERY_HUNGRY", balance: 0 }),
    ...activeNudges({ ...base, quests: [quest("nghe", true), quest("doc", false)] }),
    ...activeNudges({ ...base, quests: [quest("nghe", true)] }),
  ];
  assert.equal(all.length, 5);
  for (const n of all) {
    const words = `${n.header} ${n.text} ${n.action?.label ?? ""}`;
    assert.doesNotMatch(words, /Bready/);
    assert.doesNotMatch(words, /\p{Extended_Pictographic}/u);
    assert.notEqual(n.action?.type === "link" ? n.action.url : "", "/listening");
  }
});

test("hourInVietnam is UTC+7", () => {
  assert.equal(hourInVietnam(new Date("2026-11-09T11:30:00Z")), 18);
  assert.equal(hourInVietnam(new Date("2026-11-09T20:00:00Z")), 3);
});

test("a pet fed and hungry again the same day says so again", () => {
  const morning = activeNudges({ ...base, satietyState: "HUNGRY", lastFedAt: "2026-11-10T01:00:00.000Z" });
  const evening = activeNudges({ ...base, satietyState: "HUNGRY", lastFedAt: "2026-11-11T04:58:00.000Z" });
  assert.notEqual(morning[0].key, evening[0].key);
  // The morning line was seen; the evening one is new.
  assert.equal(pickNudge(evening, [morning[0].key])?.kind, "HUNGRY");
  // The same hunger is still said once.
  assert.equal(pickNudge(evening, [evening[0].key])?.kind === "HUNGRY", false);
});

test("the pet's own card says it is hungry, and only then", () => {
  assert.equal(hungerLine({ satietyState: "NORMAL", balance: 50, feedCost: 10 }), null);
  assert.equal(hungerLine({ satietyState: "FULL", balance: 50, feedCost: 10 }), null);
  assert.deepEqual(hungerLine({ satietyState: "HUNGRY", balance: 50, feedCost: 10 }), {
    veryHungry: false,
    short: 0,
    text: "Bụng tớ đói rồi. Cho tớ ăn một phần nhé?",
  });
  const broke = hungerLine({ satietyState: "VERY_HUNGRY", balance: 4, feedCost: 20 });
  assert.equal(broke?.veryHungry, true);
  assert.equal(broke?.short, 16);
  assert.match(broke?.text ?? "", /Cậu còn thiếu 16 Bánh Mì/);
});

test("a line counts as seen only where the learner can see it", () => {
  // Wide screen: the bubble shows it whenever the pet is on screen.
  assert.equal(petLineShown({ wideScreen: true, petOnScreen: true, panelOpen: false }), true);
  // Phone: no bubble, so only the open panel shows it.
  assert.equal(petLineShown({ wideScreen: false, petOnScreen: true, panelOpen: false }), false);
  assert.equal(petLineShown({ wideScreen: false, petOnScreen: true, panelOpen: true }), true);
  // A hidden pet (practice room, tutor open) shows nothing.
  assert.equal(petLineShown({ wideScreen: true, petOnScreen: false, panelOpen: true }), false);
});

// ---- the pet panel shows what is true right now, not only what the bubble has not said yet

test("panelNudge: the open panel shows the pet's hunger even after the bubble was seen and the page reloaded", () => {
  const nudges = activeNudges({ ...base, satietyState: "VERY_HUNGRY" });
  // Everything is already said today, so the bubble picks nothing and nothing is held.
  assert.equal(pickNudge(nudges, nudges.map((n) => n.key)), null);
  const line = panelNudge(nudges, null);
  assert.equal(line?.kind, "HUNGRY");
  assert.match(line?.text ?? "", /đói lả/);
});

test("panelNudge: a held line wins; nothing true means nothing to show; the most important comes first", () => {
  const nudges = activeNudges({ ...base, satietyState: "HUNGRY", streak: 4, hourVN: 20 });
  assert.equal(nudges[0].kind, "HUNGRY");
  assert.ok(nudges.length >= 2);
  assert.equal(panelNudge(nudges, nudges[1])?.kind, nudges[1].kind);
  assert.equal(panelNudge([], null), null);
  // Once fed and no longer hungry, the line is gone from the panel as well.
  assert.equal(panelNudge(activeNudges(base), null), null);
});

test("panelNudge: the quest line stays in the bubble, never in the panel", () => {
  const quests = [quest("nghe", true), quest("doc", false), quest("viet", false)];
  const nudges = activeNudges({ ...base, quests });
  assert.equal(nudges.some((n) => n.kind === "QUESTS"), true);
  assert.equal(panelNudge(nudges, null), null);
  assert.equal(panelNudge(nudges, nudges.find((n) => n.kind === "QUESTS") ?? null), null);
});

test("panelNudge: with a quest line and hunger, the panel shows the hunger", () => {
  const quests = [quest("nghe", true), quest("doc", false), quest("viet", false)];
  const nudges = activeNudges({ ...base, satietyState: "HUNGRY", quests });
  assert.equal(panelNudge(nudges, nudges.find((n) => n.kind === "QUESTS") ?? null)?.kind, "HUNGRY");
  assert.equal(panelNudge(nudges, null)?.kind, "HUNGRY");
});

test("panelNudge: the streak reminder still shows", () => {
  const nudges = activeNudges({ ...base, streak: 4, hourVN: 20, quests: [quest("nghe", false)] });
  assert.equal(nudges.some((n) => n.kind === "STREAK"), true);
  assert.equal(panelNudge(nudges, null)?.kind, "STREAK");
});

test("panelNudge: the thank-you after a feed is never filtered", () => {
  const reply = feedReply({
    petName: "Bready",
    satiety: 100,
    feedCost: 10,
    balanceAfter: 50,
    expAwarded: 5,
    feedCount: 1,
    quests: [],
  });
  assert.equal(panelNudge([], reply)?.kind, "FED");
});

// ---- the pet's answer to a feed

const fed: FeedReplyInput = {
  petName: "Cú Mèo Thông Thái",
  satiety: 85,
  feedCost: 20,
  balanceAfter: 40,
  expAwarded: 0,
  feedCount: 2,
  quests: [quest("nghe", false), quest("doc", false)],
};

test("feedReply: a pet that is full thanks the learner, wishes good studying and points to the next quest", () => {
  const reply = feedReply({ ...fed, feedCount: 0 });
  assert.equal(reply.kind, "FED");
  assert.equal(reply.header, "Cú Mèo Thông Thái · Cảm ơn cậu");
  assert.match(reply.text, /Cảm ơn cậu nhiều, tớ no rồi/);
  assert.match(reply.text, /học thật vui/);
  assert.deepEqual(reply.action, { type: "link", label: "Bắt đầu", url: "/nghe" });
  // The other wording asks the learner to earn Bánh Mì to keep feeding the pet.
  assert.match(feedReply({ ...fed, feedCount: 1 }).text, /kiếm Bánh Mì để nuôi tớ/);
});

test("feedReply: a pet that is nearly full says it is not full yet and offers one more feed", () => {
  const reply = feedReply({ ...fed, satiety: 70, feedCount: 0 });
  assert.match(reply.text, /chưa no|gần no|còn hơi đói/);
  assert.match(reply.text, /gần no rồi/);
  assert.deepEqual(reply.action, { type: "feed", label: "Cho ăn thêm (20 Bánh Mì)" });
});

test("feedReply: a pet that is still hungry thanks the learner and asks for more", () => {
  const reply = feedReply({ ...fed, satiety: 30, feedCount: 0 });
  assert.match(reply.text, /^Cảm ơn cậu! Nhưng tớ vẫn chưa no, cho tớ ăn thêm nhé\?$/);
  assert.deepEqual(reply.action, { type: "feed", label: "Cho ăn thêm (20 Bánh Mì)" });
  assert.match(feedReply({ ...fed, satiety: 30, feedCount: 1 }).text, /vẫn đói lắm/);
});

test("feedReply: when the learner cannot pay for another feed it says how much is missing and points to the next quest", () => {
  const reply = feedReply({ ...fed, satiety: 30, feedCost: 20, balanceAfter: 5 });
  assert.match(reply.text, /thiếu 15 Bánh Mì/);
  assert.match(reply.text, /làm nhiệm vụ hôm nay/);
  assert.deepEqual(reply.action, { type: "link", label: "Bắt đầu", url: "/nghe" });
});

test("feedReply: the EXP a feed gave is said, and nothing is said when it gave none", () => {
  assert.match(feedReply({ ...fed, expAwarded: 5 }).text, / \(\+5 EXP\)$/);
  assert.doesNotMatch(feedReply({ ...fed, expAwarded: 0 }).text, /EXP/);
  assert.match(feedReply({ ...fed, satiety: 30, balanceAfter: 5, expAwarded: 5 }).text, /\(\+5 EXP\)$/);
});

test("feedReply: the boundaries are the server's (80 is full, 50 is nearly full, 49 is hungry)", () => {
  assert.match(feedReply({ ...fed, satiety: 80, feedCount: 0 }).text, /no rồi/);
  assert.match(feedReply({ ...fed, satiety: 79, feedCount: 0 }).text, /gần no rồi/);
  assert.match(feedReply({ ...fed, satiety: 50, feedCount: 0 }).text, /gần no rồi/);
  assert.match(feedReply({ ...fed, satiety: 49, feedCount: 0 }).text, /vẫn chưa no/);
});

test("feedReply: without a quest to point to a full pet still answers, with no button", () => {
  const reply = feedReply({ ...fed, quests: [] });
  assert.equal(reply.action, undefined);
  assert.ok(reply.text.length > 0);
});

test("feedReplyInput: takes the price paid from the pet before, and the next price and the numbers from the pet after", () => {
  const input = feedReplyInput({
    petName: "Bready",
    before: { feedCost: 10 },
    after: { satiety: 65, feedCost: 20, feedExpReward: 5, dailyFeedCount: 1 },
    balanceBefore: 25,
  });
  assert.deepEqual(input, {
    petName: "Bready",
    satiety: 65,
    feedCost: 20,
    balanceAfter: 15,
    expAwarded: 5,
    feedCount: 1,
    quests: [],
  });
  // Never a negative balance, and sensible defaults when the server leaves things out.
  const sparse = feedReplyInput({ petName: "x", before: undefined, after: { satiety: 90 }, balanceBefore: 3 });
  assert.equal(sparse.balanceAfter, 0);
  assert.equal(sparse.feedCost, 10);
  assert.equal(sparse.expAwarded, 0);
  assert.equal(sparse.feedCount, 1);
});
