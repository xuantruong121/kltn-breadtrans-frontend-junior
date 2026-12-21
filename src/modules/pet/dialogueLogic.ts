/**
 * What the companion pet says, and when. Pure: no storage, no clock, no React.
 *
 * Owner 2026-11-09: the pet speaks only when something new happens, each thing once a day.
 * A reload or a page change never brings back a bubble the learner has already seen.
 */

import { getPetRecommendation } from "./petLogic.ts";
import { greetingOpener, pickVariant, speciesTail } from "./petGreeting.ts";

export type PetNudgeKind = "GREETING" | "HUNGRY" | "STREAK" | "QUESTS" | "FED";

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
  /** The daily quest type from the server, e.g. DO_LISTENING. */
  type?: string;
  title?: string;
  description?: string | null;
  isCompleted: boolean;
  actionLabel?: string;
  actionUrl?: string;
}

const QUEST_PHRASES: Record<string, string> = {
  DO_LISTENING: "bài nghe",
  DO_READING: "bài đọc",
  DO_WRITING: "bài viết",
  DO_SPEAKING: "bài nói",
  PRACTICE_SPEAKING: "bài luyện phát âm",
  PERFECT_QUIZ: "một bài làm đúng hết",
};

/**
 * A quest as a noun phrase that fits inside a sentence. A quest title is a
 * heading ("Làm đúng 100% một bài"), which reads stiffly mid-sentence; an
 * unknown type falls back to the title with a lower-case first letter.
 */
export function questPhrase(quest: Pick<PetNudgeQuest, "type" | "title">): string {
  const known = quest.type ? QUEST_PHRASES[quest.type] : undefined;
  if (known) return known;
  const title = quest.title?.trim();
  if (!title) return "nhiệm vụ tiếp theo";
  return title.charAt(0).toLowerCase() + title.slice(1);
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
  /**
   * Set only when the learner has just arrived (a new session): the pet greets
   * first. `id` names that session, `gapDays` is how long they were away.
   */
  greeting?: { id: string; gapDays?: number } | null;
  /** The learner's given name, for the greeting; "cậu" when empty. */
  learnerName?: string;
  /** For the species' own closing line in the greeting. */
  speciesId?: string;
  /** Picks between wordings; the same seed always gives the same words. 0 when left out. */
  seed?: number;
}

/** Streak lengths the greeting celebrates. */
export const STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30];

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
  seed?: number;
}): { veryHungry: boolean; text: string; short: number } | null {
  if (input.satietyState !== "HUNGRY" && input.satietyState !== "VERY_HUNGRY") return null;
  const veryHungry = input.satietyState === "VERY_HUNGRY";
  const short = Math.max(0, input.feedCost - input.balance);
  const seed = input.seed ?? 0;
  const opening = veryHungry
    ? pickVariant(
        [
          "Tớ đói lả rồi. Nhịn lâu nữa là sức khỏe tụt đó.",
          "Tớ đói run cả người rồi. Cho tớ ăn sớm nhé, kẻo sức khỏe tụt mất.",
        ],
        seed,
      )
    : pickVariant(
        ["Bụng tớ đói rồi. Cho tớ ăn một phần nhé?", "Tớ hơi đói rồi. Cho tớ ăn một bữa nhé?"],
        seed,
      );
  return {
    veryHungry,
    short,
    text: short > 0 ? `${opening} Cậu còn thiếu ${short} Bánh Mì, làm nhiệm vụ hôm nay là có thêm.` : opening,
  };
}

/** Everything worth saying right now, most important first. */
export function activeNudges(input: PetNudgeInput): PetNudge[] {
  const name = input.petName.trim() || "Thú ảo";
  const seed = input.seed ?? 0;
  const next = getPetRecommendation(input.quests);
  const nextLink: PetNudgeAction | undefined = next
    ? { type: "link", label: next.actionLabel, url: next.actionUrl }
    : undefined;
  const total = input.quests.length;
  const done = input.quests.filter((q) => q.isCompleted).length;
  const streakAtRisk =
    input.streak > 0 && input.hourVN >= STREAK_REMINDER_HOUR && input.activitiesCount === 0 && done === 0;
  const nudges: PetNudge[] = [];

  const hunger = hungerLine({ ...input, seed });
  const hungerAction: PetNudgeAction | undefined = hunger
    ? hunger.short > 0
      ? nextLink
      : { type: "feed", label: `Cho ăn (${input.feedCost} Bánh Mì)` }
    : undefined;

  if (input.greeting) {
    // The greeting is said first. Everything that is true now is also listed
    // after it, so once the greeting is shown they count as said (usePetDialogue).
    const call = input.learnerName?.trim() || "cậu";
    let context: string;
    let action: PetNudgeAction | undefined;
    const gap = input.greeting.gapDays ?? 0;
    if (gap >= 2) {
      context = pickVariant(
        [
          `Lâu quá mới thấy cậu, tớ nhớ cậu đó. Mình học lại từ từ nhé.`,
          `${gap} ngày rồi cậu mới ghé, tớ chờ mãi. Hôm nay học một bài nhẹ thôi cũng được.`,
        ],
        seed,
      );
      action = nextLink;
    } else if (STREAK_MILESTONES.includes(input.streak)) {
      context = pickVariant(
        [
          `Chuỗi ${input.streak} ngày rồi, giỏi quá! Giữ nhịp này nhé.`,
          `Cậu học liền ${input.streak} ngày rồi đó, tớ tự hào lắm.`,
        ],
        seed,
      );
      action = nextLink;
    } else if (hunger) {
      context = hunger.text;
      action = hungerAction;
    } else if (streakAtRisk) {
      context = pickVariant(
        [
          `Hôm nay cậu chưa học bài nào. Giữ chuỗi ${input.streak} ngày bằng một bài nhé.`,
          `Chuỗi ${input.streak} ngày đang chờ cậu, một bài ngắn là giữ được.`,
        ],
        seed,
      );
      action = nextLink;
    } else if (total > 0 && done < total && next) {
      context =
        done === 0
          ? pickVariant(
              [
                `Hôm nay có ${total} nhiệm vụ đang chờ. Bắt đầu với ${questPhrase(next)} nhé?`,
                `Có ${total} nhiệm vụ hôm nay, mình làm ${questPhrase(next)} trước nha?`,
              ],
              seed,
            )
          : pickVariant(
              [
                `Cậu xong ${done}/${total} nhiệm vụ rồi. Còn ${questPhrase(next)} nữa thôi.`,
                `Được ${done}/${total} nhiệm vụ rồi. Làm tiếp ${questPhrase(next)} nhé.`,
              ],
              seed,
            );
      action = nextLink;
    } else if (total > 0 && done === total) {
      context = pickVariant(
        [
          "Hôm nay cậu xong hết nhiệm vụ rồi. Nghỉ chút hay học thêm đều được.",
          "Nhiệm vụ hôm nay xong cả rồi. Tớ vui lắm, cậu cứ thong thả.",
        ],
        seed,
      );
    } else {
      const ask = pickVariant(
        ["Hôm nay mình học gì đây?", "Cậu bắt đầu khi nào sẵn sàng nhé."],
        seed,
      );
      const tail = speciesTail(input.speciesId, seed);
      context = tail ? `${ask} ${tail}` : ask;
    }
    nudges.push({
      key: `greet:${input.greeting.id}`,
      kind: "GREETING",
      header: `${name} · Xin chào`,
      text: `${greetingOpener(input.hourVN, seed)}, ${call}! ${context}`,
      action,
    });
  }

  if (hunger) {
    nudges.push({
      // One line per hunger: fed and hungry again later is said again.
      key: `hungry:${input.satietyState}${input.lastFedAt ? `:${input.lastFedAt}` : ""}`,
      kind: "HUNGRY",
      header: `${name} · Đang đói`,
      text: hunger.text,
      action: hungerAction,
    });
  }

  if (streakAtRisk) {
    nudges.push({
      key: "streak-risk",
      kind: "STREAK",
      header: `${name} · Giữ chuỗi`,
      text: pickVariant(
        [
          `Hôm nay cậu chưa học bài nào. Học một bài để giữ chuỗi ${input.streak} ngày nhé.`,
          `Chuỗi ${input.streak} ngày của cậu sắp đứt rồi. Học một bài ngắn thôi cũng giữ được.`,
        ],
        seed,
      ),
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
            text: pickVariant(
              [
                next
                  ? `Xong ${done}/${total} nhiệm vụ hôm nay rồi. Còn: ${next.title}.`
                  : `Xong ${done}/${total} nhiệm vụ hôm nay rồi.`,
                next
                  ? `Được ${done}/${total} nhiệm vụ rồi. Làm tiếp ${next.title} nhé.`
                  : `Được ${done}/${total} nhiệm vụ rồi.`,
              ],
              seed,
            ),
            action: nextLink,
          }
        : {
            key: "quests:done",
            kind: "QUESTS",
            header: `${name} · Nhiệm vụ hôm nay`,
            text: pickVariant(
              [
                `Xong cả ${total} nhiệm vụ hôm nay rồi. Giỏi quá!`,
                `Cả ${total} nhiệm vụ hôm nay xong hết rồi. Tớ tự hào về cậu.`,
              ],
              seed,
            ),
          },
    );
  }

  return nudges;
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
  /** Feeds today, counting this one; picks between four wordings. */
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
  const variant = Math.abs(Math.trunc(input.feedCount)) % 4;
  const next = getPetRecommendation(input.quests);
  const nextLink: PetNudgeAction | undefined = next
    ? { type: "link", label: next.actionLabel, url: next.actionUrl }
    : undefined;
  const exp = input.expAwarded > 0 ? ` (+${input.expAwarded} EXP)` : "";
  const header = `${name} · Cảm ơn cậu`;

  if (input.satiety >= PET_FULL_SATIETY) {
    const text = [
      "Cảm ơn cậu nhiều, tớ no rồi! Chúc cậu học thật vui nhé.",
      "No căng bụng luôn! Cảm ơn cậu. Cố gắng làm nhiệm vụ kiếm Bánh Mì để nuôi tớ tiếp nhé.",
      "Ngon quá, bụng tớ tròn xoe rồi! Giờ tớ ngồi xem cậu học nhé.",
      "Tớ no nê rồi, cảm ơn cậu đã nhớ đến tớ. Học vui nha!",
    ][variant];
    return { key: "fed", kind: "FED", header, text: text + exp, action: nextLink };
  }

  const opening = (
    input.satiety >= PET_NEAR_FULL_SATIETY
      ? [
          "Cảm ơn cậu! Tớ gần no rồi, thêm một bữa nữa là no hẳn.",
          "Ngon quá, cảm ơn cậu! Tớ còn hơi đói một chút, cho tớ ăn thêm nhé?",
          "Ưm, ngon thật! Tớ gần no rồi, còn một góc bụng nữa thôi.",
          "Cảm ơn cậu nhé, tớ khá no rồi. Cho thêm một chút nữa là đủ.",
        ]
      : [
          "Cảm ơn cậu! Nhưng tớ vẫn chưa no, cho tớ ăn thêm nhé?",
          "Cảm ơn cậu nhiều! Bụng tớ vẫn đói lắm, xin cậu cho tớ ăn thêm.",
          "Ngon quá! Nhưng bụng tớ còn trống nhiều, cho tớ thêm một bữa nhé?",
          "Tớ cảm ơn cậu! Tớ vẫn đang đói, cậu cho tớ ăn thêm được không?",
        ]
  )[variant];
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
