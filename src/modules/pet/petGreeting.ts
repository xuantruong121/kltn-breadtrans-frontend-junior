/**
 * The pieces of the pet's greeting that need no React and no storage: how a
 * "new session" is told from a reload, the learner's given name, the part of
 * the day, and which of several wordings is used. The greeting itself is put
 * together in dialogueLogic.ts.
 */

/** localStorage key of the last visit stamp. */
export const GREETING_STAMP_KEY = "breadtrans.pet.session";

/** Away for this long (or more) and the next visit is a new session. */
export const SESSION_GAP_MS = 30 * 60 * 1000;

/** A stable non-negative integer from a text, so a wording does not flicker between renders. */
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** One wording from a pool; seeds that follow each other give different wordings. */
export function pickVariant<T>(pool: readonly T[], seed: number): T {
  const size = pool.length;
  const index = ((Math.trunc(seed) % size) + size) % size;
  return pool[index];
}

/** What a Vietnamese learner is called: the last word of the full name. */
export function givenName(fullName?: string | null): string {
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return words.length > 0 ? words[words.length - 1] : "";
}

export type DayPeriod = "morning" | "noon" | "afternoon" | "evening" | "night";

/** Part of the day for an hour in Vietnam time, 0-23. */
export function dayPeriod(hour: number): DayPeriod {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 13) return "noon";
  if (hour >= 13 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

const OPENERS: Record<DayPeriod, readonly string[]> = {
  morning: ["Chào buổi sáng", "Buổi sáng tốt lành"],
  noon: ["Chào buổi trưa", "Trưa rồi"],
  afternoon: ["Chào buổi chiều", "Chiều rồi"],
  evening: ["Chào buổi tối", "Tối rồi"],
  night: ["Khuya rồi", "Tớ vẫn thức đây"],
};

export function greetingOpener(hour: number, seed: number): string {
  return pickVariant(OPENERS[dayPeriod(hour)], seed);
}

/** A closing line in each species' own manner; two per species, for the plain greeting only. */
const SPECIES_TAILS: Record<string, readonly string[]> = {
  bready: ["Tớ nướng nóng sẵn rồi, học thôi.", "Có tớ ở đây, cậu cứ thong thả."],
  owly: ["Cú thích nhất lúc cậu mở sách ra.", "Tớ đã canh sách cho cậu rồi."],
  mimi: ["Tớ vừa vươn vai xong, cậu bắt đầu đi.", "Tớ ngồi cạnh cậu học cùng nhé."],
  foxy: ["Tai nghe tớ đeo sẵn rồi, nghe thôi.", "Tớ nhanh chân lắm, theo kịp cậu."],
  petbun: ["Bun đứng đây cổ vũ cậu.", "Bun chờ cậu từ nãy giờ."],
};

export function speciesTail(speciesId: string | undefined, seed: number): string {
  const pool = speciesId ? SPECIES_TAILS[speciesId] : undefined;
  return pool ? pickVariant(pool, seed) : "";
}

/** Calendar days from one "YYYY-MM-DD" key to another; undefined when either is not a date key. */
export function dayGap(fromKey?: string, toKey?: string): number | undefined {
  const parse = (key?: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? "");
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
  };
  const from = parse(fromKey);
  const to = parse(toKey);
  if (from === undefined || to === undefined) return undefined;
  return Math.round((to - from) / 86_400_000);
}

export interface GreetingStamp {
  userId: string;
  /** When the learner was last seen with the pet on screen, ms. */
  at: number;
  /** How many sessions this learner has had here. */
  n: number;
  /** The date key of that visit. */
  day: string;
}

/** The stored stamp when it is this learner's, otherwise null. */
export function parseStamp(raw: string | null, userId: string): GreetingStamp | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<GreetingStamp>;
    if (
      s.userId !== userId ||
      typeof s.at !== "number" ||
      typeof s.n !== "number" ||
      typeof s.day !== "string"
    )
      return null;
    return { userId, at: s.at, n: s.n, day: s.day };
  } catch {
    return null;
  }
}

export interface GreetingSession {
  /** A new session: greet. A reload or a short break inside one is not. */
  fresh: boolean;
  /** Names a fresh session (empty otherwise); unique, so signing out and in again greets again. */
  id: string;
  n: number;
  /** Days since the last visit, only for a fresh session that has an earlier visit. */
  gapDays?: number;
  /** What to store now. */
  stamp: GreetingStamp;
}

export function resolveGreetingSession(
  raw: string | null,
  userId: string,
  nowMs: number,
  dateKey: string,
): GreetingSession {
  const last = parseStamp(raw, userId);
  // A clock that went backwards is not a break.
  if (last && nowMs - last.at < SESSION_GAP_MS) {
    return { fresh: false, id: "", n: last.n, stamp: { userId, at: nowMs, n: last.n, day: dateKey } };
  }
  const n = (last?.n ?? 0) + 1;
  return {
    fresh: true,
    id: String(nowMs),
    n,
    gapDays: last ? dayGap(last.day, dateKey) : undefined,
    stamp: { userId, at: nowMs, n, day: dateKey },
  };
}

/** Today's date in Vietnam as YYYY-MM-DD, the same shape as the server's date key. */
export function vietnamDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * The stored stamp with its time and day refreshed, or null when there is
 * nothing of this learner's to refresh. It never creates a stamp: the first one
 * is made when the pet greets, so the beat cannot swallow the greeting. A stamp
 * already past the session gap is left as it is for the same reason: the page
 * beats on its first render, a moment before the pet decides to greet.
 */
export function bumpStampRaw(
  raw: string | null,
  userId: string,
  nowMs: number,
  dayKey: string,
): string | null {
  const last = parseStamp(raw, userId);
  if (!last || nowMs - last.at >= SESSION_GAP_MS) return null;
  const stamp: GreetingStamp = { userId, at: nowMs, n: last.n, day: dayKey };
  return JSON.stringify(stamp);
}
