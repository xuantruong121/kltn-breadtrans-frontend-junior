/**
 * What the companion pet says, and when. Pure: no storage, no clock, no React.
 *
 * Owner 2026-11-09: the pet speaks only when something new happens, each thing once a day.
 * A reload or a page change never brings back a bubble the learner has already seen.
 */

import { getPetRecommendation } from "./petLogic.ts";

export type PetNudgeKind = "HUNGRY" | "STREAK" | "QUESTS" | "FED";

export type PetNudgeAction =
  | { type: "feed"; label: string }
  | { type: "link"; label: string; url: string };

export interface PetNudge {
  /** Identifies the thing being said, so it is said once a day. */
  key: string;
  kind: PetNudgeKind;
  header: string;
  text: string;
  action?: PetNudgeAction;
}

export interface PetNudgeQuest {
  title?: string;
  description?: string | null;
  isCompleted: boolean;
  actionLabel?: string;
  actionUrl?: string;
}

export interface PetNudgeInput {
  petName: string;
  /** As the server computes it: FULL, NORMAL, HUNGRY or VERY_HUNGRY. */
  satietyState?: string;
  balance: number;
  feedCost: number;
  /**
   * When the pet last ate. A pet that is fed and gets hungry again later the
   * same day says so again: that is a new thing happening.
   */
  lastFedAt?: string | null;
  streak: number;
  /** Hour of the day in Vietnam time, 0-23. */
  hourVN: number;
  /** Learning activities recorded today. */
  activitiesCount: number;
  quests: PetNudgeQuest[];
}

/** From this hour on, a learner who has not studied today is reminded about the streak. */
export const STREAK_REMINDER_HOUR = 18;

/**
 * What a hungry pet says, or null when it is not hungry. Used by the floating
 * bubble and, without the once-a-day rule, by the pet's own card on the
 * dashboard and on the pet page (the floating pet is not shown there).
 */
export function hungerLine(input: {
  satietyState?: string;
  balance: number;
  feedCost: number;
}): { veryHungry: boolean; text: string; short: number } | null {
  if (input.satietyState !== "HUNGRY" && input.satietyState !== "VERY_HUNGRY") return null;
  const veryHungry = input.satietyState === "VERY_HUNGRY";
  const short = Math.max(0, input.feedCost - input.balance);
  const opening = veryHungry
    ? "Tớ đói lả rồi. Nhịn lâu nữa là sức khỏe tụt đó."
    : "Bụng tớ đói rồi. Cho tớ ăn một phần nhé?";
  return {
    veryHungry,
    short,
    text: short > 0 ? `${opening} Cậu còn thiếu ${short} Bánh Mì, làm nhiệm vụ hôm nay là có thêm.` : opening,
  };
}

/** Everything worth saying right now, most important first. */
export function activeNudges(input: PetNudgeInput): PetNudge[] {
  const name = input.petName.trim() || "Thú ảo";
  const next = getPetRecommendation(input.quests);
  const nextLink: PetNudgeAction | undefined = next
    ? { type: "link", label: next.actionLabel, url: next.actionUrl }
    : undefined;
  const total = input.quests.length;
  const done = input.quests.filter((q) => q.isCompleted).length;
  const nudges: PetNudge[] = [];

  const hunger = hungerLine(input);
  if (hunger) {
    nudges.push({
      // One line per hunger: fed and hungry again later is said again.
      key: `hungry:${input.satietyState}${input.lastFedAt ? `:${input.lastFedAt}` : ""}`,
      kind: "HUNGRY",
      header: `${name} · Đang đói`,
      text: hunger.text,
      action: hunger.short > 0 ? nextLink : { type: "feed", label: `Cho ăn (${input.feedCost} Bánh Mì)` },
    });
  }

  if (
    input.streak > 0 &&
    input.hourVN >= STREAK_REMINDER_HOUR &&
    input.activitiesCount === 0 &&
    done === 0
  ) {
    nudges.push({
      key: "streak-risk",
      kind: "STREAK",
      header: `${name} · Giữ chuỗi`,
      text: `Hôm nay cậu chưa học bài nào. Học một bài để giữ chuỗi ${input.streak} ngày nhé.`,
      action: nextLink,
    });
  }

  if (total > 0 && done > 0) {
    nudges.push(
      done < total
        ? {
            key: `quests:${done}`,
            kind: "QUESTS",
            header: `${name} · Nhiệm vụ hôm nay`,
            text: next
              ? `Xong ${done}/${total} nhiệm vụ hôm nay rồi. Còn: ${next.title}.`
              : `Xong ${done}/${total} nhiệm vụ hôm nay rồi.`,
            action: nextLink,
          }
        : {
            key: "quests:done",
            kind: "QUESTS",
            header: `${name} · Nhiệm vụ hôm nay`,
            text: `Xong cả ${total} nhiệm vụ hôm nay rồi. Giỏi quá!`,
          },
    );
  }

  return nudges;
}

/**
 * What the open pet panel shows: the line the pet is holding, or else the most
 * important thing that is true right now. The once-a-day rule governs only the
 * speech bubble that pops up by itself; a learner who opens the panel is asking,
 * so a pet that is still hungry says so even after the bubble was seen or the
 * page was reloaded. The quest line (QUESTS) stays in the bubble: the panel has
 * its own "Nhiệm vụ hôm nay" card, and saying it twice was the owner's
 * complaint (2026-11-29).
 */
export function panelNudge(nudges: PetNudge[], held: PetNudge | null): PetNudge | null {
  if (held && held.kind !== "QUESTS") return held;
  return nudges.find((n) => n.kind !== "QUESTS") ?? null;
}

/** The server's fullness thresholds (gamification getPetSatietyState): FULL from 80, NORMAL from 50. */
export const PET_FULL_SATIETY = 80;
export const PET_NEAR_FULL_SATIETY = 50;

export interface FeedReplyInput {
  petName: string;
  /** Fullness after this feed, 0-100. */
  satiety: number;
  /** What the NEXT feed costs. */
  feedCost: number;
  /** Bánh Mì left after paying for this feed. */
  balanceAfter: number;
  /** EXP this feed gave; 0 once the day's rewarded feeds are used. */
  expAwarded: number;
  /** Feeds today, counting this one; picks between two wordings. */
  feedCount: number;
  quests: PetNudgeQuest[];
}

/**
 * What the pet says right after it is fed, in place of a "fed" toast. Three
 * cases by how full it is now: full (thanks, good luck studying, earn Bánh Mì
 * to feed it again), nearly full, and still hungry (thanks, and asks for more,
 * with the feed button when the learner can pay or the next quest when not).
 */
export function feedReply(input: FeedReplyInput): PetNudge {
  const name = input.petName.trim() || "Thú ảo";
  const variant = Math.abs(Math.trunc(input.feedCount)) % 2;
  const next = getPetRecommendation(input.quests);
  const nextLink: PetNudgeAction | undefined = next
    ? { type: "link", label: next.actionLabel, url: next.actionUrl }
    : undefined;
  const exp = input.expAwarded > 0 ? ` (+${input.expAwarded} EXP)` : "";
  const header = `${name} · Cảm ơn cậu`;

  if (input.satiety >= PET_FULL_SATIETY) {
    const text =
      variant === 0
        ? "Cảm ơn cậu nhiều, tớ no rồi! Chúc cậu học thật vui nhé."
        : "No căng bụng luôn! Cảm ơn cậu. Cố gắng làm nhiệm vụ kiếm Bánh Mì để nuôi tớ tiếp nhé.";
    return { key: "fed", kind: "FED", header, text: text + exp, action: nextLink };
  }

  const opening =
    input.satiety >= PET_NEAR_FULL_SATIETY
      ? variant === 0
        ? "Cảm ơn cậu! Tớ gần no rồi, thêm một bữa nữa là no hẳn."
        : "Ngon quá, cảm ơn cậu! Tớ còn hơi đói một chút, cho tớ ăn thêm nhé?"
      : variant === 0
        ? "Cảm ơn cậu! Nhưng tớ vẫn chưa no, cho tớ ăn thêm nhé?"
        : "Cảm ơn cậu nhiều! Bụng tớ vẫn đói lắm, xin cậu cho tớ ăn thêm.";
  const short = Math.max(0, input.feedCost - input.balanceAfter);
  if (short === 0)
    return {
      key: "fed",
      kind: "FED",
      header,
      text: opening + exp,
      action: { type: "feed", label: `Cho ăn thêm (${input.feedCost} Bánh Mì)` },
    };
  return {
    key: "fed",
    kind: "FED",
    header,
    text: `${opening} Cậu còn thiếu ${short} Bánh Mì, làm nhiệm vụ hôm nay là có thêm.${exp}`,
    action: nextLink,
  };
}

/**
 * What the pet needs to answer a feed: the pet before it, the pet the server
 * returned (fullness, next price, EXP, feeds today) and the Bánh Mì balance
 * before paying.
 */
export function feedReplyInput(args: {
  petName: string;
  before: { feedCost?: number } | null | undefined;
  after: { satiety: number; feedCost?: number; feedExpReward?: number; dailyFeedCount?: number };
  balanceBefore: number;
  quests?: PetNudgeQuest[];
}): FeedReplyInput {
  const paid = args.before?.feedCost ?? 10;
  return {
    petName: args.petName,
    satiety: args.after.satiety,
    feedCost: args.after.feedCost ?? paid,
    balanceAfter: Math.max(0, args.balanceBefore - paid),
    expAwarded: args.after.feedExpReward ?? 0,
    feedCount: args.after.dailyFeedCount ?? 1,
    quests: args.quests ?? [],
  };
}

/** The most important thing not yet said today, or null. */
export function pickNudge(nudges: PetNudge[], seen: readonly string[]): PetNudge | null {
  return nudges.find((n) => !seen.includes(n.key)) ?? null;
}

/**
 * Whether the learner can see what the pet says right now, so that it may be
 * counted as said today. On a wide screen the line is in the speech bubble or
 * in the open panel while the pet is on screen; on a phone the bubble is not
 * shown, so the line is seen only in the open panel.
 */
export function petLineShown(input: { wideScreen: boolean; petOnScreen: boolean; panelOpen: boolean }): boolean {
  if (!input.petOnScreen) return false;
  return input.wideScreen || input.panelOpen;
}

/** localStorage key holding what the pet has already said today. */
export const NUDGES_SEEN_KEY = "breadtrans.pet.nudges";

interface SeenRecord {
  userId: string;
  dateKey: string;
  seen: string[];
}

/** What was said today to this learner. Another day or another learner starts empty. */
export function parseSeen(raw: string | null, userId: string, dateKey: string): string[] {
  if (!raw) return [];
  try {
    const record = JSON.parse(raw) as Partial<SeenRecord>;
    if (record.userId !== userId || record.dateKey !== dateKey || !Array.isArray(record.seen)) return [];
    return record.seen.filter((k): k is string => typeof k === "string");
  } catch {
    return [];
  }
}

/** The stored value after these keys have been said. */
export function recordSeen(raw: string | null, userId: string, dateKey: string, keys: string[]): string {
  const seen = parseSeen(raw, userId, dateKey);
  for (const key of keys) if (!seen.includes(key)) seen.push(key);
  return JSON.stringify({ userId, dateKey, seen } satisfies SeenRecord);
}

/** Hour of the day in Vietnam (UTC+7, no daylight saving). */
export function hourInVietnam(at: Date): number {
  return (at.getUTCHours() + 7) % 24;
}
