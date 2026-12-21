"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Star } from "lucide-react";
import { storyService, type StoryCaseListItem } from "@/lib/api/services/story.service";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { useAuthStore } from "@/stores/authStore";
import { SceneArt } from "../art/SceneArt";
import { Portrait } from "../art/Portrait";

const LEVEL_LABEL: Record<string, string> = {
  STARTER: "Khởi đầu",
  BASIC: "Cơ bản",
  INTERMEDIATE: "Trung cấp",
  ADVANCED: "Nâng cao",
};

function actionLabel(c: StoryCaseListItem): string {
  if (c.status === "IN_PROGRESS" || c.replaying) return "Tiếp tục điều tra";
  if (c.status === "SOLVED") return "Phá lại để lấy thêm sao";
  return "Nhận hồ sơ";
}

/** The lobby of Thám Tử Bánh Mì on /arena: the case file on the desk. */
export function MysteryLobby({ isGuest, onGuest }: { isGuest: boolean; onGuest: () => void }) {
  const router = useRouter();
  const { user } = useAuthStore();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["story-cases", user?.id],
    queryFn: storyService.list,
    enabled: !isGuest,
    staleTime: 15_000,
  });

  const open = async (c: StoryCaseListItem) => {
    if (isGuest) return onGuest();
    setError(null);
    setOpeningId(c.id);
    try {
      if (c.status === "SOLVED" && !c.replaying) await storyService.restart(c.id);
      else await storyService.start(c.id);
      router.push(`/arena/mystery?case=${encodeURIComponent(c.id)}`);
    } catch (e) {
      setError(getApiErrorMessage(e, "Không mở được hồ sơ. Vui lòng thử lại."));
      setOpeningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100">
        <SceneArt place="counter" className="absolute inset-0 h-full w-full opacity-60" />
        <div className="relative space-y-3 bg-gradient-to-r from-slate-950/90 via-slate-950/70 to-transparent p-6 sm:p-8">
          <h1 className="text-3xl font-black text-white sm:text-4xl">Thám Tử Bánh Mì</h1>
          <p className="max-w-xl text-lg text-slate-200">
            Phố Bánh Mì có chuyện lạ. Nhân chứng chỉ nói tiếng Anh, thú ảo của bạn là trợ lý. Nghe, đọc, hỏi cung và tìm ra thủ phạm.
          </p>
          <div className="flex gap-2 pt-1" aria-hidden="true">
            {(["hana", "ben", "cora", "victor"] as const).map((s) => (
              <Portrait key={s} speaker={s} className="h-16 w-14 rounded bg-slate-800/80" />
            ))}
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </p>
      )}

      {isGuest ? (
        <div>
          <p className="text-slate-700 dark:text-slate-300">Đăng nhập để nhận hồ sơ vụ án đầu tiên. Phá án lần đầu được thưởng Bánh Mì.</p>
          <button
            type="button"
            onClick={onGuest}
            className="mt-3 min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Nhận hồ sơ
          </button>
        </div>
      ) : isError ? (
        <div role="alert">
          <p className="text-slate-800 dark:text-slate-200">Không tải được hồ sơ vụ án. Vui lòng thử lại.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 min-h-12 rounded-lg border border-amber-500 px-6 font-bold text-amber-700 hover:bg-amber-500/10 focus-visible:outline-2 focus-visible:outline-amber-500 dark:text-amber-300"
          >
            Thử lại
          </button>
        </div>
      ) : isLoading ? (
        <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Đang mở tủ hồ sơ…
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {(data?.cases ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {c.titleVi} <span className="text-base font-semibold text-slate-600 dark:text-slate-300">· {c.title}</span>
                </h2>
                <p className="mt-1 max-w-prose text-slate-700 dark:text-slate-300">{c.blurbVi}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                  <span>Mức {LEVEL_LABEL[c.level] ?? c.level}</span>
                  <span>{c.steps} cảnh, khoảng 15 phút</span>
                  <span>
                    Thưởng lần đầu: {c.rewards["1"]} / {c.rewards["2"]} / {c.rewards["3"]} Bánh Mì (1 / 2 / 3 sao)
                  </span>
                </p>
                {c.bestStars !== null && (
                  <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-amber-700 dark:text-amber-300" aria-label={`Tốt nhất ${c.bestStars} sao`}>
                    {[1, 2, 3].map((n) => (
                      <Star key={n} className={`h-4 w-4 ${n <= (c.bestStars ?? 0) ? "fill-amber-500 text-amber-500" : "text-slate-300 dark:text-slate-300"}`} aria-hidden />
                    ))}
                    <span className="ml-1">Đã phá án</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => open(c)}
                disabled={openingId !== null}
                className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:opacity-60"
              >
                {openingId === c.id && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {actionLabel(c)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
