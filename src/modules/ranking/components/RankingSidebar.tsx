"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { HallOfFame, RankingActivity, UserBadge } from "@/lib/api/services/gamification.service";
import { BadgesCabinet } from "@/modules/arena/components/BadgesCabinet";
import { badgeViews, nextBadge, type BadgeFacts } from "@/modules/arena/badges";
import { PersonAvatar } from "./RankingBoard";
import { timeAgo } from "../rankingLogic";

const HALL = [
  { key: "xp", title: "Bậc thầy XP", unit: (v: number) => `${v.toLocaleString("vi-VN")} XP` },
  { key: "streak", title: "Chuỗi dài nhất", unit: (v: number) => `${v.toLocaleString("vi-VN")} ngày` },
  { key: "referral", title: "Đại sứ giới thiệu", unit: (v: number) => `${v.toLocaleString("vi-VN")} bạn` },
] as const;

/** Đại sảnh danh vọng, the recent activity and the learner's badges, in the right column. */
export function RankingSidebar({
  hall,
  activity,
  isGuest,
  myBadges,
  facts,
}: {
  hall: HallOfFame | undefined;
  activity: RankingActivity[] | undefined;
  isGuest: boolean;
  myBadges: UserBadge[];
  facts: BadgeFacts;
}) {
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const views = badgeViews(facts, myBadges);
  const earned = views.filter((v) => v.earnedAt !== null).length;
  const next = nextBadge(views);

  return (
    <aside className="space-y-6">
      <section aria-labelledby="hall-title" className="space-y-3">
        <h2 id="hall-title" className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
          Đại sảnh danh vọng
        </h2>
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {HALL.map((h) => {
            const who = hall?.[h.key] ?? null;
            return (
              <li key={h.key} className="px-4 py-3">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">{h.title}</p>
                {who ? (
                  <div className="mt-2 flex items-center gap-3">
                    <PersonAvatar name={who.displayName} url={who.avatarUrl} size={40} frame={who.avatarFrame} badge={who.badgeKey} />
                    <p className="min-w-0 flex-1 truncate font-bold text-slate-900 dark:text-slate-100">{who.displayName}</p>
                    <p className="shrink-0 font-extrabold tabular-nums text-sky-700 dark:text-sky-400">{h.unit(who.value)}</p>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">Chưa có ai.</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="feed-title" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="feed-title" className="font-bold text-slate-900 dark:text-slate-100">
          Hoạt động học tập gần đây
        </h2>
        {activity && activity.length > 0 ? (
          <ul className="mt-2 max-h-96 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-800">
            {activity.map((a) => (
              <li key={a.id} className="flex items-start gap-3 py-2.5">
                <PersonAvatar name={a.name} url={a.avatarUrl} size={32} />
                <div className="min-w-0 text-sm">
                  <p className="break-words text-slate-800 dark:text-slate-200">
                    <span className="font-bold">{a.name}</span> {a.text}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{timeAgo(a.at, now)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">Chưa có hoạt động nào.</p>
        )}
      </section>

      <section aria-labelledby="badges-title" className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 id="badges-title" className="font-bold text-slate-900 dark:text-slate-100">
            Huy hiệu của bạn
          </h2>
          {!isGuest && <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">{earned}/{views.length} đã đạt</span>}
        </div>
        {isGuest ? (
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">Đăng nhập để xem huy hiệu bạn đã đạt và những huy hiệu sắp đạt.</p>
        ) : (
          <>
            {next?.current && (
              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/50">
                <p className="text-sm text-slate-800 dark:text-slate-200">
                  Gần đạt nhất: <span className="font-bold">{next.name}</span>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <span className="block h-full bg-sky-600" style={{ width: `${Math.round(next.current.ratio * 100)}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                  {next.current.value.toLocaleString("vi-VN")}/{next.current.target.toLocaleString("vi-VN")} {next.current.unit}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setCabinetOpen(true)}
              className="mt-3 w-full rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Xem tủ huy hiệu
            </button>
          </>
        )}
      </section>

      {cabinetOpen && (
        <div className="fixed inset-0 z-[100] flex overflow-y-auto bg-slate-900/60 p-4" onClick={() => setCabinetOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Tủ huy hiệu" className="relative m-auto w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setCabinetOpen(false)}
              aria-label="Đóng tủ huy hiệu"
              className="absolute right-3 top-3 z-10 rounded-lg bg-white/90 p-1.5 text-slate-700 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300"
            >
              <X size={18} strokeWidth={2.25} aria-hidden="true" />
            </button>
            <BadgesCabinet myBadges={myBadges} facts={facts} />
          </div>
        </div>
      )}
    </aside>
  );
}
