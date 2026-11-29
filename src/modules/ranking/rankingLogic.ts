/**
 * Bảng xếp hạng in the browser: labels, how a value reads, how long ago, the
 * initials for a learner without a picture, and the weekly league line. Pure.
 */
import { formatStudyTime } from "../../lib/practice/studyTime.ts";

export type RankingMetric = "xp" | "time" | "streak" | "referral";
export type RankingPeriod = "today" | "week" | "month" | "all";

export const METRICS: { id: RankingMetric; label: string }[] = [
  { id: "xp", label: "XP" },
  { id: "time", label: "Thời gian" },
  { id: "streak", label: "Chuỗi" },
  { id: "referral", label: "Giới thiệu" },
];

export const PERIODS: { id: RankingPeriod; label: string }[] = [
  { id: "today", label: "Hôm nay" },
  { id: "week", label: "Tuần này" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Tất cả" },
];

export type PodiumPlace = 1 | 2 | 3;

/**
 * How a podium place looks (owner 2026-11-29: the top three were bare). The
 * plinth is lowest for third place and highest for first; the classes are whole
 * strings so Tailwind keeps them.
 */
export function podiumStyle(place: PodiumPlace) {
  const styles = {
    1: {
      word: "Hạng nhất",
      avatar: 104,
      medalSize: 30,
      medalFill: "fill-amber-500",
      ring: "ring-4 ring-amber-400",
      plinth:
        "h-16 sm:h-24 border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200",
      value: "text-xl text-amber-600 dark:text-amber-400",
    },
    2: {
      word: "Hạng nhì",
      avatar: 80,
      medalSize: 26,
      medalFill: "fill-slate-400",
      ring: "ring-4 ring-slate-300 dark:ring-slate-500",
      plinth:
        "h-12 sm:h-[72px] border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
      value: "text-sm text-slate-700 dark:text-slate-300",
    },
    3: {
      word: "Hạng ba",
      avatar: 80,
      medalSize: 26,
      medalFill: "fill-orange-600",
      ring: "ring-4 ring-orange-300 dark:ring-orange-700",
      plinth:
        "h-9 sm:h-12 border-orange-300 bg-orange-100 text-orange-900 dark:border-orange-700 dark:bg-orange-950/40 dark:text-orange-200",
      value: "text-sm text-slate-700 dark:text-slate-300",
    },
  } as const;
  return styles[place];
}

/** The streak is today's streak: it has no period. */
export function hasPeriods(metric: RankingMetric): boolean {
  return metric !== "streak";
}

/** "27.900 XP", "3 giờ 20 phút" (the value is seconds), "233 ngày", "3 bạn". */
export function formatValue(metric: RankingMetric, value: number): string {
  if (metric === "time") return formatStudyTime(value);
  const n = value.toLocaleString("vi-VN");
  return metric === "xp" ? `${n} XP` : metric === "streak" ? `${n} ngày` : `${n} bạn`;
}

/** The column heading for the value. */
export function valueHeading(metric: RankingMetric): string {
  return metric === "xp" ? "XP" : metric === "time" ? "Thời gian" : metric === "streak" ? "Chuỗi" : "Đã mời";
}

/** "vừa xong", "4 phút trước", "2 giờ trước", "3 ngày trước". */
export function timeAgo(iso: string, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

/** "Nguyễn Ngọc Tín" → "NT"; "Chip" → "CH"; nothing → "?". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase("vi-VN");
  return (words[0][0] + words[words.length - 1][0]).toLocaleUpperCase("vi-VN");
}

export type LeagueStandingLike = {
  tier: string;
  xpToPromotion: number | null;
  inDemotionZone: boolean;
  xpToLeaveDemotion: number | null;
};

/** One line on the weekly league, for "Vị trí của bạn". */
export function leagueLine(league: LeagueStandingLike | null): string | null {
  if (!league) return null;
  const tier = `Hạng ${league.tier}`;
  if (league.inDemotionZone)
    return league.xpToLeaveDemotion !== null
      ? `${tier} · đang ở vùng xuống hạng, cần thêm ${league.xpToLeaveDemotion.toLocaleString("vi-VN")} XP để thoát`
      : `${tier} · đang ở vùng xuống hạng`;
  if (league.xpToPromotion === null) return `${tier} · hạng cao nhất`;
  if (league.xpToPromotion === 0) return `${tier} · đang ở vùng lên hạng tuần này`;
  return `${tier} · cần thêm ${league.xpToPromotion.toLocaleString("vi-VN")} XP để vào vùng lên hạng`;
}

/** What "Vị trí của bạn" says when the learner is not on the board yet. */
export function emptyPlace(metric: RankingMetric, period: RankingPeriod): string {
  if (metric === "streak") return "Chưa có chuỗi ngày học";
  if (metric === "referral") return "Chưa mời được bạn nào";
  if (metric === "time")
    return period === "today" ? "Chưa học hôm nay" : period === "week" ? "Chưa học tuần này" : period === "month" ? "Chưa học tháng này" : "Chưa có thời gian học";
  return period === "today" ? "Chưa có XP hôm nay" : period === "week" ? "Chưa có XP tuần này" : period === "month" ? "Chưa có XP tháng này" : "Chưa có XP";
}
