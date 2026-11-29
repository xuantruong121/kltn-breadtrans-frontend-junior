"use client";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Crown } from "lucide-react";
import { AvatarImage } from "@/components/ui/AvatarImage";
import { BadgeGlyph } from "@/components/ui/BadgeGlyph";
import { resolveAvatarFrame, resolveUserBadge } from "@/lib/avatar/avatarCustomizationLogic";
import type { Cosmetics } from "@/lib/avatar/cosmetics";
import type { RankingEntry, RankingResponse } from "@/lib/api/services/gamification.service";
import { PodiumMedal } from "./PodiumMedal";
import { METRICS, PERIODS, emptyPlace, formatValue, hasPeriods, initials, leagueLine, podiumStyle, valueHeading, type PodiumPlace as Place, type RankingMetric, type RankingPeriod } from "../rankingLogic";

const TIER_TONE: Record<string, string> = {
  Đồng: "bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900",
  Bạc: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  Vàng: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900",
  "Bạch Kim": "bg-cyan-50 text-cyan-800 ring-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:ring-cyan-900",
  "Kim Cương": "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900",
};

export function TierChip({ tier }: { tier: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${TIER_TONE[tier] ?? TIER_TONE["Đồng"]}`}>
      {tier}
    </span>
  );
}

/**
 * A learner's round avatar at a pixel size. `frame` and `badge` are that
 * learner's own shop items from the API (owner 2026-11-19), never the viewer's.
 */
export function PersonAvatar({
  name,
  url,
  size,
  ring = "",
  frame = null,
  badge = null,
}: {
  name: string;
  url: string | null;
  size: number;
  ring?: string;
  frame?: string | null;
  badge?: string | null;
}) {
  const worn = resolveAvatarFrame(frame);
  const shown = resolveUserBadge(badge);
  const face = (
    <span
      className={`relative z-10 flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ${worn ? `${worn.containerRingClass} ${worn.fallbackBgClass}` : `bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 ${ring}`}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size / 3) }}
    >
      <AvatarImage src={url} alt="" className="h-full w-full object-cover" fallback={initials(name)} />
    </span>
  );
  if (!worn && !shown) return face;

  const badgeSize = Math.max(16, Math.round(size * 0.36));
  return (
    <span className="relative isolate inline-flex shrink-0" style={{ width: size, height: size }}>
      {worn && (
        <img
          src={worn.svgUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[165%] w-[165%] max-w-none -translate-x-1/2 -translate-y-1/2 select-none"
        />
      )}
      {face}
      {shown && (
        <span
          title={shown.name}
          className="absolute -bottom-0.5 -right-0.5 z-30 flex items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"
          style={{ width: badgeSize, height: badgeSize }}
        >
          <BadgeGlyph badge={shown} className="size-3/4" imgClassName="h-full w-full object-contain p-px" />
        </span>
      )}
    </span>
  );
}

function Segmented<T extends string>({ items, value, onChange, label, size = "md" }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; size?: "md" | "sm" }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
      {items.map((item) => (
        <button
          key={item.id}
          role="tab"
          type="button"
          aria-selected={value === item.id}
          onClick={() => onChange(item.id)}
          className={`rounded-lg font-semibold transition-colors ${size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs sm:text-sm"} ${
            value === item.id ? "bg-sky-600 text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/**
 * One place on the podium (owner 2026-11-29): the learner, a medal at the corner
 * of the picture, a crown for first place, and a plinth whose height and number
 * say the place. Second place stands left of first, third on the right.
 */
function PodiumPlace({ entry, metric, place }: { entry: RankingEntry; metric: RankingMetric; place: Place }) {
  const reduce = Boolean(useReducedMotion());
  const style = podiumStyle(place);
  return (
    <motion.div
      data-podium-place={place}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: place === 1 ? 0 : place === 2 ? 0.1 : 0.2, type: "spring", stiffness: 240, damping: 22 }}
      className={`flex min-w-0 flex-1 flex-col items-center text-center ${place === 1 ? "order-2" : place === 2 ? "order-1" : "order-3"}`}
    >
      <div className="relative">
        {place === 1 && (
          <Crown size={30} strokeWidth={2} className="absolute -top-8 left-1/2 -translate-x-1/2 fill-amber-300 text-amber-600" aria-hidden="true" />
        )}
        <PersonAvatar name={entry.displayName} url={entry.avatarUrl} size={style.avatar} ring={style.ring} frame={entry.avatarFrame} badge={entry.badgeKey} />
        <PodiumMedal place={place} className="absolute -bottom-1 -right-2 z-40" />
      </div>
      <p className={`mt-3 w-full truncate font-bold text-slate-900 dark:text-slate-100 ${place === 1 ? "text-lg" : "text-sm"}`}>{entry.displayName}</p>
      <p className={`font-extrabold tabular-nums ${style.value}`}>{formatValue(metric, entry.value)}</p>
      <div
        data-podium-plinth={place}
        role="img"
        aria-label={style.word}
        className={`mt-3 flex w-full items-center justify-center rounded-t-xl border border-b-0 ${style.plinth}`}
      >
        <span aria-hidden="true" className="text-3xl font-black tabular-nums sm:text-4xl">
          {place}
        </span>
      </div>
    </motion.div>
  );
}

/** Tabs, the top three on a podium, the table from rank 4, and the learner's own place. */
export function RankingBoard({
  data,
  isLoading,
  metric,
  period,
  onMetric,
  onPeriod,
  isGuest,
  myName,
  myAvatar,
  myCosmetics,
  onLogin,
}: {
  data: RankingResponse | undefined;
  isLoading: boolean;
  metric: RankingMetric;
  period: RankingPeriod;
  onMetric: (m: RankingMetric) => void;
  onPeriod: (p: RankingPeriod) => void;
  isGuest: boolean;
  myName: string;
  myAvatar: string | null;
  myCosmetics: Cosmetics;
  onLogin: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const entries = data?.entries ?? [];
  const top = entries.slice(0, 3);
  const rest = entries.slice(3, expanded ? 50 : 10);
  const hidden = Math.max(0, Math.min(entries.length, 50) - 10);
  const me = data?.me ?? null;

  return (
    <section aria-label="Bảng xếp hạng" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented items={METRICS} value={metric} onChange={(m) => { onMetric(m); setExpanded(false); }} label="Tiêu chí xếp hạng" />
        {hasPeriods(metric) && <Segmented items={PERIODS} value={period} onChange={(p) => { onPeriod(p); setExpanded(false); }} label="Kỳ xếp hạng" size="sm" />}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white px-4 pb-0 pt-12 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
        {isLoading ? (
          <div className="mx-auto h-40 max-w-md animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" aria-hidden="true" />
        ) : top.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-700 dark:text-slate-300">Chưa có ai trên bảng này. Hãy là người đầu tiên!</p>
        ) : (
          <div className="flex items-end justify-center gap-3 sm:gap-6">
            {top.map((e) => (
              <PodiumPlace key={e.userId} entry={e} metric={metric} place={e.rank as 1 | 2 | 3} />
            ))}
          </div>
        )}
      </div>

      {rest.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Fixed layout: a long name truncates instead of pushing the value column out. */}
          <table className="w-full table-fixed text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th scope="col" className="w-14 px-4 py-3 text-left sm:w-20 sm:px-6">Hạng</th>
                <th scope="col" className="px-2 py-3 text-left">Học viên</th>
                <th scope="col" className="hidden w-24 px-2 py-3 text-center sm:table-cell">Cấp độ</th>
                <th scope="col" className="w-28 px-4 py-3 text-right sm:w-32 sm:px-6">{valueHeading(metric)}</th>
              </tr>
            </thead>
            <tbody>
              {rest.map((e) => (
                <tr key={e.userId} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-3 font-bold tabular-nums text-slate-700 dark:text-slate-300 sm:px-6">{e.rank}</td>
                  <td className="px-2 py-3">
                    <span className="flex min-w-0 items-center gap-3">
                      <PersonAvatar name={e.displayName} url={e.avatarUrl} size={36} frame={e.avatarFrame} badge={e.badgeKey} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900 dark:text-slate-100">{e.displayName}</span>
                        <TierChip tier={e.tier} />
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-2 py-3 text-center sm:table-cell">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">Cấp {e.level}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 sm:px-6">{formatValue(metric, e.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!expanded && hidden > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-3 text-sm font-semibold text-emerald-700 hover:bg-slate-50 dark:border-slate-800 dark:text-emerald-400 dark:hover:bg-slate-800/50"
            >
              Xem thêm {hidden} học viên khác
              <ChevronDown size={16} strokeWidth={2.25} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950/30 sm:px-6">
        {isGuest ? (
          <>
            <p className="flex-1 text-sm text-emerald-900 dark:text-emerald-200">Đăng nhập để xem vị trí của bạn trên bảng xếp hạng.</p>
            <button type="button" onClick={onLogin} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">
              Đăng nhập
            </button>
          </>
        ) : (
          <>
            <PersonAvatar
              name={myName}
              url={myAvatar}
              size={44}
              ring="ring-2 ring-emerald-300 dark:ring-emerald-700"
              frame={myCosmetics.avatarFrame}
              badge={myCosmetics.badgeKey}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Vị trí của bạn</p>
              {/* Wraps instead of ending in "…" (owner 2026-11-26: the league line was cut). */}
              <p className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                {me?.rank ? `Hạng ${me.rank} trên ${data?.total.toLocaleString("vi-VN")} học viên` : emptyPlace(metric, period)} · {myName}
              </p>
              {me && leagueLine(me.league) && <p className="break-words text-xs text-emerald-900 dark:text-emerald-200">{leagueLine(me.league)}</p>}
              {metric === "streak" && me?.record !== undefined && me.record > 0 && (
                <p className="text-xs text-emerald-900 dark:text-emerald-200">Kỷ lục chuỗi: {me.record.toLocaleString("vi-VN")} ngày</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Cấp {me?.level ?? 1}</p>
              <p className="font-extrabold tabular-nums text-slate-900 dark:text-slate-100">{formatValue(metric, me?.value ?? 0)}</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
