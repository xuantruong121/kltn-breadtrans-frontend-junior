import test from "node:test";
import assert from "node:assert/strict";
import {
  dayGap,
  bumpStampRaw,
  dayPeriod,
  givenName,
  GREETING_STAMP_KEY,
  hashSeed,
  parseStamp,
  pickVariant,
  resolveGreetingSession,
  SESSION_GAP_MS,
  speciesTail,
  vietnamDateKey,
} from "./petGreeting.ts";

test("givenName is the last word of the full name, empty when there is none", () => {
  assert.equal(givenName("Nguyễn Văn Thái"), "Thái");
  assert.equal(givenName("  Trường "), "Trường");
  assert.equal(givenName(""), "");
  assert.equal(givenName(null), "");
  assert.equal(givenName(undefined), "");
});

test("dayPeriod follows the Vietnamese day", () => {
  assert.equal(dayPeriod(5), "morning");
  assert.equal(dayPeriod(10), "morning");
  assert.equal(dayPeriod(11), "noon");
  assert.equal(dayPeriod(12), "noon");
  assert.equal(dayPeriod(13), "afternoon");
  assert.equal(dayPeriod(17), "afternoon");
  assert.equal(dayPeriod(18), "evening");
  assert.equal(dayPeriod(21), "evening");
  assert.equal(dayPeriod(22), "night");
  assert.equal(dayPeriod(0), "night");
  assert.equal(dayPeriod(4), "night");
});

test("pickVariant is stable for a seed and never repeats on the next seed", () => {
  const pool = ["a", "b", "c"];
  assert.equal(pickVariant(pool, 7), pickVariant(pool, 7));
  for (let seed = 0; seed < 20; seed++) {
    assert.notEqual(pickVariant(pool, seed), pickVariant(pool, seed + 1));
  }
  assert.equal(pickVariant(["only"], 99), "only");
  assert.equal(pickVariant(pool, -1), "c");
});

test("hashSeed is a stable non-negative integer", () => {
  assert.equal(hashSeed("7:2026-12-21"), hashSeed("7:2026-12-21"));
  assert.notEqual(hashSeed("7:2026-12-21"), hashSeed("7:2026-12-22"));
  assert.ok(Number.isInteger(hashSeed("x")) && hashSeed("x") >= 0);
});

test("speciesTail has a line for each known species and none for an unknown one", () => {
  for (const id of ["bready", "owly", "mimi", "foxy", "petbun"]) {
    assert.ok(speciesTail(id, 0).length > 0, id);
    assert.notEqual(speciesTail(id, 0), speciesTail(id, 1), id);
  }
  assert.equal(speciesTail("dragon", 0), "");
  assert.equal(speciesTail(undefined, 0), "");
});

test("dayGap counts calendar days between two date keys", () => {
  assert.equal(dayGap("2026-12-19", "2026-12-21"), 2);
  assert.equal(dayGap("2026-12-21", "2026-12-21"), 0);
  assert.equal(dayGap("2026-11-30", "2026-12-01"), 1);
  assert.equal(dayGap(undefined, "2026-12-21"), undefined);
  assert.equal(dayGap("nonsense", "2026-12-21"), undefined);
});

test("a first visit is a fresh session with no gap to report", () => {
  const now = Date.parse("2026-12-21T01:00:00Z");
  const r = resolveGreetingSession(null, "7", now, "2026-12-21");
  assert.equal(r.fresh, true);
  assert.equal(r.n, 1);
  assert.equal(r.gapDays, undefined);
  assert.equal(r.id, String(now));
  assert.deepEqual(r.stamp, { userId: "7", at: now, n: 1, day: "2026-12-21" });
});

test("a reload within the gap is the same session and does not greet again", () => {
  const t0 = Date.parse("2026-12-21T01:00:00Z");
  const first = resolveGreetingSession(null, "7", t0, "2026-12-21");
  const raw = JSON.stringify(first.stamp);
  const later = resolveGreetingSession(raw, "7", t0 + SESSION_GAP_MS - 1, "2026-12-21");
  assert.equal(later.fresh, false);
  assert.equal(later.n, 1);
  assert.equal(later.stamp.at, t0 + SESSION_GAP_MS - 1);
});

test("coming back after the gap starts a new session and reports days away", () => {
  const t0 = Date.parse("2026-12-18T01:00:00Z");
  const raw = JSON.stringify({ userId: "7", at: t0, n: 3, day: "2026-12-18" });
  const back = resolveGreetingSession(raw, "7", Date.parse("2026-12-21T01:00:00Z"), "2026-12-21");
  assert.equal(back.fresh, true);
  assert.equal(back.n, 4);
  assert.equal(back.gapDays, 3);
  const sameDay = resolveGreetingSession(raw, "7", t0 + SESSION_GAP_MS, "2026-12-18");
  assert.equal(sameDay.fresh, true);
  assert.equal(sameDay.gapDays, 0);
});

test("another learner on the same browser starts from nothing", () => {
  const raw = JSON.stringify({ userId: "7", at: 1000, n: 5, day: "2026-12-21" });
  assert.equal(parseStamp(raw, "8"), null);
  const r = resolveGreetingSession(raw, "8", 1500, "2026-12-21");
  assert.equal(r.fresh, true);
  assert.equal(r.n, 1);
});

test("bad storage reads as no earlier visit, and a clock that went backwards is not a new session", () => {
  assert.equal(parseStamp("{not json", "7"), null);
  assert.equal(parseStamp(JSON.stringify({ userId: "7" }), "7"), null);
  const raw = JSON.stringify({ userId: "7", at: 10_000, n: 2, day: "2026-12-21" });
  assert.equal(resolveGreetingSession(raw, "7", 5_000, "2026-12-21").fresh, false);
});

test("the storage key is its own", () => {
  assert.equal(GREETING_STAMP_KEY, "breadtrans.pet.session");
});

test("vietnamDateKey is the Vietnam calendar day, across the UTC midnight", () => {
  // 2026-12-21 16:59 UTC is 23:59 in Vietnam; one minute later it is the 22nd.
  assert.equal(vietnamDateKey(new Date("2026-12-21T16:59:00Z")), "2026-12-21");
  assert.equal(vietnamDateKey(new Date("2026-12-21T17:00:00Z")), "2026-12-22");
});

test("bumpStampRaw refreshes the time and day of this learner's stamp and keeps the count", () => {
  const raw = JSON.stringify({ userId: "7", at: 1000, n: 3, day: "2026-12-20" });
  const next = bumpStampRaw(raw, "7", 5000, "2026-12-21");
  assert.deepEqual(JSON.parse(next as string), { userId: "7", at: 5000, n: 3, day: "2026-12-21" });
});

test("bumpStampRaw never creates a stamp and never touches another learner's", () => {
  assert.equal(bumpStampRaw(null, "7", 5000, "2026-12-21"), null);
  assert.equal(bumpStampRaw("{bad", "7", 5000, "2026-12-21"), null);
  const other = JSON.stringify({ userId: "8", at: 1000, n: 3, day: "2026-12-20" });
  assert.equal(bumpStampRaw(other, "7", 5000, "2026-12-21"), null);
});

test("a long stay away from the pet keeps the session alive, so coming back is not a new greeting", () => {
  const t0 = 1_000_000;
  let raw: string | null = JSON.stringify(resolveGreetingSession(null, "7", t0, "2026-12-21").stamp);
  // 45 minutes in a practice room: the layout beats every minute, the pet is not mounted.
  for (let m = 1; m <= 45; m++) raw = bumpStampRaw(raw, "7", t0 + m * 60_000, "2026-12-21") ?? raw;
  const back = resolveGreetingSession(raw, "7", t0 + 46 * 60_000, "2026-12-21");
  assert.equal(back.fresh, false);
  // Without the beat the same return counts as a new session.
  const stale = JSON.stringify(resolveGreetingSession(null, "7", t0, "2026-12-21").stamp);
  assert.equal(resolveGreetingSession(stale, "7", t0 + 46 * 60_000, "2026-12-21").fresh, true);
});

test("bumpStampRaw leaves a stale stamp alone, so the return after a break still greets", () => {
  const t0 = 1_000_000;
  const raw = JSON.stringify({ userId: "7", at: t0, n: 2, day: "2026-12-21" });
  // The layout beats on the first render of a page; the pet decides a little later.
  assert.equal(bumpStampRaw(raw, "7", t0 + SESSION_GAP_MS, "2026-12-21"), null);
  assert.equal(bumpStampRaw(raw, "7", t0 + SESSION_GAP_MS - 1, "2026-12-21") !== null, true);
  assert.equal(resolveGreetingSession(raw, "7", t0 + SESSION_GAP_MS, "2026-12-21").fresh, true);
});
