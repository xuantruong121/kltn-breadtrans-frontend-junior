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
  feedReply,
  feedReplyInput,
  type FeedReplyInput,
  questPhrase,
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

test("the thank-you after a feed is a FED line", () => {
  const reply = feedReply({
    petName: "Bready",
    satiety: 100,
    feedCost: 10,
    balanceAfter: 50,
    expAwarded: 5,
    feedCount: 1,
    quests: [],
  });
  assert.equal(reply.kind, "FED");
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

// ---- the greeting and the wordings

const greet = { id: "1766300000000" };

test("a new session is greeted first, by part of the day and given name", () => {
  const nudges = activeNudges({ ...base, hourVN: 8, greeting: greet, learnerName: "Thái" });
  assert.equal(nudges[0].kind, "GREETING");
  assert.equal(nudges[0].key, "greet:1766300000000");
  assert.equal(nudges[0].header, "Cú Mèo Thông Thái · Xin chào");
  assert.match(nudges[0].text, /^(Chào buổi sáng|Buổi sáng tốt lành), Thái! /);
  assert.match(activeNudges({ ...base, hourVN: 20, greeting: greet })[0].text, /^(Chào buổi tối|Tối rồi), cậu! /);
  assert.equal(activeNudges({ ...base, hourVN: 20 })[0]?.kind === "GREETING", false);
});

test("a greeting that is not asked for is not made", () => {
  assert.equal(activeNudges({ ...base, greeting: null }).length, 0);
});

test("the greeting says the most useful thing first: away, a streak milestone, hunger, the streak at risk, quests, praise", () => {
  const ctx = (extra: Partial<PetNudgeInput> & { gap?: number }) =>
    activeNudges({ ...base, hourVN: 9, greeting: { ...greet, gapDays: extra.gap }, ...extra })[0];

  const away = ctx({ gap: 3, streak: 7, satietyState: "HUNGRY" });
  assert.match(away.text, /3 ngày|Lâu quá/);

  const milestone = ctx({ streak: 7, satietyState: "HUNGRY" });
  assert.match(milestone.text, /7 ngày/);

  const hungry = ctx({ streak: 4, satietyState: "HUNGRY" });
  assert.match(hungry.text, /đói/);
  assert.deepEqual(hungry.action, { type: "feed", label: "Cho ăn (10 Bánh Mì)" });

  const risk = ctx({ hourVN: 19 });
  assert.match(risk.text, /chuỗi 4 ngày/);
  assert.deepEqual(risk.action, { type: "link", label: "Bắt đầu", url: "/nghe" });

  const todo = ctx({});
  assert.match(todo.text, /3 nhiệm vụ/);
  assert.match(todo.text, /nghe/);
  assert.deepEqual(todo.action, { type: "link", label: "Bắt đầu", url: "/nghe" });

  const part = ctx({ quests: [quest("nghe", true), quest("doc", false), quest("viet", false)] });
  assert.match(part.text, /1\/3/);
  assert.match(part.text, /doc/);

  const done = ctx({ quests: [quest("nghe", true), quest("doc", true)] });
  assert.match(done.text, /xong hết|xong cả/);
  assert.equal(done.action, undefined);
});

test("with nothing to say the greeting asks how the day goes, in the species' own manner", () => {
  const plain = activeNudges({ ...base, quests: [], hourVN: 9, greeting: greet })[0];
  assert.doesNotMatch(plain.text, /nhiệm vụ/);
  const owl = activeNudges({ ...base, quests: [], hourVN: 9, greeting: greet, speciesId: "owly" })[0];
  assert.ok(owl.text.length > plain.text.length);
});

test("the greeting does not hide what else is true: hunger and quests are still listed after it", () => {
  const kinds = activeNudges({ ...base, satietyState: "HUNGRY", hourVN: 20, greeting: greet }).map((n) => n.kind);
  assert.deepEqual(kinds, ["GREETING", "HUNGRY", "STREAK"]);
});

test("each thing the pet says has more than one wording, and the next seed picks a different one", () => {
  const wordings = (input: Partial<PetNudgeInput>) => {
    const out = [0, 1].map((seed) => activeNudges({ ...base, ...input, seed })[0].text);
    return out;
  };
  const cases: Partial<PetNudgeInput>[] = [
    { satietyState: "HUNGRY" },
    { satietyState: "VERY_HUNGRY" },
    { hourVN: 20 },
    { quests: [quest("nghe", true), quest("doc", false)] },
    { quests: [quest("nghe", true)] },
    { quests: [], greeting: greet },
    { quests: [quest("nghe", false)], greeting: greet },
  ];
  for (const c of cases) {
    const [a, b] = wordings(c);
    assert.notEqual(a, b, JSON.stringify(c));
  }
});

test("the first wording of each line is the one the pet has always used", () => {
  assert.equal(activeNudges({ ...base, satietyState: "HUNGRY" })[0].text, "Bụng tớ đói rồi. Cho tớ ăn một phần nhé?");
  assert.match(activeNudges({ ...base, satietyState: "VERY_HUNGRY" })[0].text, /Nhịn lâu nữa là sức khỏe tụt đó/);
});

test("a feed is answered in four different wordings in a row", () => {
  for (const satiety of [100, 70, 30]) {
    const texts = [0, 1, 2, 3].map((feedCount) => feedReply({ ...fed, satiety, feedCount }).text);
    assert.equal(new Set(texts).size, 4, `satiety ${satiety}`);
  }
});

test("the greeting and the new wordings have no emoji and no hard-coded pet name", () => {
  const lines: string[] = [];
  for (const seed of [0, 1, 2, 3]) {
    for (const hourVN of [2, 8, 12, 15, 20]) {
      for (const extra of [
        {},
        { satietyState: "HUNGRY" },
        { satietyState: "VERY_HUNGRY", balance: 0 },
        { quests: [quest("nghe", true), quest("doc", false)] },
        { quests: [quest("nghe", true)] },
        { quests: [] },
      ] as Partial<PetNudgeInput>[]) {
        for (const n of activeNudges({ ...base, ...extra, hourVN, seed, greeting: { ...greet, gapDays: seed === 3 ? 4 : undefined }, speciesId: "foxy" })) {
          lines.push(`${n.header} ${n.text} ${n.action?.label ?? ""}`);
        }
      }
    }
    for (const satiety of [100, 70, 30]) lines.push(feedReply({ ...fed, satiety, feedCount: seed }).text);
  }
  assert.ok(lines.length > 50);
  for (const l of lines) {
    assert.doesNotMatch(l, /Bready/);
    assert.doesNotMatch(l, /\p{Extended_Pictographic}/u);
    assert.doesNotMatch(l, /undefined|NaN|\{|\}/);
  }
});

test("a quest is named by what the learner does, not by its title", () => {
  const q = (type: string | undefined, title = "Tiêu đề") => ({ type, title });
  assert.equal(questPhrase(q("DO_LISTENING")), "bài nghe");
  assert.equal(questPhrase(q("DO_READING")), "bài đọc");
  assert.equal(questPhrase(q("DO_WRITING")), "bài viết");
  assert.equal(questPhrase(q("DO_SPEAKING")), "bài nói");
  assert.equal(questPhrase(q("PRACTICE_SPEAKING")), "bài luyện phát âm");
  assert.equal(questPhrase(q("PERFECT_QUIZ")), "một bài làm đúng hết");
});

test("an unknown quest falls back to its title with a lower-case first letter", () => {
  assert.equal(questPhrase({ type: "SOMETHING_NEW", title: "Ôn 10 từ" }), "ôn 10 từ");
  assert.equal(questPhrase({ title: "Luyện nghe 1 bài" }), "luyện nghe 1 bài");
  assert.equal(questPhrase({}), "nhiệm vụ tiếp theo");
});

test("the greeting names the next quest by its phrase", () => {
  const perfect = {
    type: "PERFECT_QUIZ",
    title: "Làm đúng 100% một bài",
    isCompleted: false,
    actionLabel: "Bắt đầu",
    actionUrl: "/arena",
  };
  for (let seed = 0; seed < 4; seed++) {
    const text = activeNudges({ ...base, quests: [perfect], hourVN: 9, greeting: greet, seed })[0].text;
    assert.doesNotMatch(text, /Làm đúng 100%/);
    assert.match(text, /một bài làm đúng hết/);
  }
});
