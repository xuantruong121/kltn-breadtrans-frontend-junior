"use client";

import { useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Loader2, X } from "lucide-react";

import { useModalAccessibility } from "@/hooks/useModalAccessibility";
import { notificationService, type WeeklyReport } from "@/lib/api/services/notification.service";
import { PRACTICE_SKILL_LABEL, type PracticeSkill } from "@/lib/learning-path/practiceLevel";
import { reportDayText, scoreDelta } from "@/lib/notifications/weeklyReport";

const emptySubscribe = () => () => {};
const SKILL_PAGE: Record<PracticeSkill, string> = {
  LISTENING: "/listening",
  READING: "/reading",
  SPEAKING: "/speaking",
  WRITING: "/writing",
};
const HEADING = "text-base font-bold text-slate-900 dark:text-slate-100";
const MUTED = "text-slate-600 dark:text-slate-400";
const LINK = "font-semibold text-blue-700 underline underline-offset-2 dark:text-blue-300";

/** This week's advice; the report of an older week has none. */
function Suggestion({ value, onClose }: { value: NonNullable<WeeklyReport["suggestion"]>; onClose: () => void }) {
  const { skill, done, target, daysToExam } = value;
  const label = skill ? PRACTICE_SKILL_LABEL[skill] : "";
  return (
    <section className="border-t border-slate-200 pt-4 dark:border-slate-800">
      <h3 className={HEADING}>Gợi ý cho tuần này</h3>
      <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
        {!skill
          ? "Tuần trước bạn đã đạt mục tiêu của cả bốn kỹ năng, cứ giữ nhịp này."
          : done >= target
            ? `Bạn đã đủ mục tiêu ${label} của tuần này (${done}/${target} bài).`
            : `Nên ưu tiên ${label}: tuần này đã làm ${done}/${target} bài.`}
        {daysToExam !== null && daysToExam > 0 ? ` Còn ${daysToExam} ngày tới ngày thi bạn đặt.` : ""}
      </p>
      {skill && done < target && (
        <Link
          href={SKILL_PAGE[skill]}
          onClick={onClose}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white transition hover:bg-blue-700"
        >
          Luyện {label}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

function ReportBody({ report, onClose }: { report: WeeklyReport; onClose: () => void }) {
  return (
    <div className="space-y-5">
      {report.total === 0 ? (
        <p className={`text-sm leading-6 ${MUTED}`}>
          Tuần đó bạn chưa luyện bài nào. Bắt đầu lại bằng một bài{" "}
          <Link href="/listening" onClick={onClose} className={LINK}>
            Nghe
          </Link>{" "}
          hoặc{" "}
          <Link href="/reading" onClick={onClose} className={LINK}>
            Đọc
          </Link>
          , mỗi bài khoảng 10 phút.
        </p>
      ) : (
        <>
          <table className="w-full text-left text-sm">
            <thead className={`border-b border-slate-200 dark:border-slate-800 ${MUTED}`}>
              <tr>
                <th scope="col" className="py-2 pr-2 font-semibold">Kỹ năng</th>
                <th scope="col" className="py-2 pr-2 text-right font-semibold">Số bài</th>
                <th scope="col" className="py-2 pr-2 text-right font-semibold">Điểm TB</th>
                <th scope="col" className="py-2 text-right font-semibold">So tuần trước</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.skills.map((s) => (
                <tr key={s.skill}>
                  <th scope="row" className="py-2.5 pr-2 font-semibold text-slate-900 dark:text-slate-100">
                    {PRACTICE_SKILL_LABEL[s.skill]}
                  </th>
                  <td className="py-2.5 pr-2 text-right tabular-nums text-slate-800 dark:text-slate-200">
                    {s.count}/{s.target}
                  </td>
                  <td className="py-2.5 pr-2 text-right tabular-nums text-slate-800 dark:text-slate-200">
                    {s.average === null ? "—" : `${s.average}%`}
                  </td>
                  <td className={`py-2.5 text-right ${MUTED}`}>{scoreDelta(s.average, s.previousAverage) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <section>
            <h3 className={HEADING}>Bài đã luyện</h3>
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
              {report.items.map((item) => (
                <li key={item.id} className="flex items-baseline justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm text-slate-900 dark:text-slate-100">{item.title}</p>
                    <p className={`text-xs ${MUTED}`}>
                      {reportDayText(item.createdAt)} · {PRACTICE_SKILL_LABEL[item.skill]}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {item.scorePercent}%
                  </span>
                </li>
              ))}
            </ul>
            {report.total > report.items.length && (
              <p className={`mt-1 text-xs ${MUTED}`}>Hiển thị {report.items.length} bài mới nhất.</p>
            )}
          </section>
        </>
      )}

      {report.mistakeTags.length > 0 && (
        <section>
          <h3 className={HEADING}>Lỗi hay gặp</h3>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
            {report.mistakeTags.join("; ")}.{" "}
            <Link href="/mistakes" onClick={onClose} className={LINK}>
              Mở Sổ lỗi để ôn lại
            </Link>
          </p>
        </section>
      )}

      {report.suggestion && <Suggestion value={report.suggestion} onClose={onClose} />}

      <p className={`text-xs leading-5 ${MUTED}`}>{report.scoreNote}</p>
    </div>
  );
}

/** Opened from a weekly report notification, in the header or the notifications page. */
export function WeeklyReportDialog({ week, onClose }: { week: string | null; onClose: () => void }) {
  const modalRef = useRef<HTMLDivElement>(null);
  const isReady = useSyncExternalStore(emptySubscribe, () => true, () => false);
  useModalAccessibility({ isOpen: Boolean(week) && isReady, onClose, modalRef });
  const { data, isError, refetch } = useQuery({
    queryKey: ["weekly-report", week],
    queryFn: () => notificationService.getWeeklyReport(week!),
    enabled: Boolean(week) && isReady,
    staleTime: 60_000,
  });
  if (!week || !isReady) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="weekly-report-title"
        tabIndex={-1}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl border border-slate-200 bg-white shadow-lg sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 id="weekly-report-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {data ? `Tổng kết tuần ${data.label}` : "Tổng kết tuần"}
            </h2>
            {data && data.total > 0 && (
              <p className={`mt-0.5 text-sm ${MUTED}`}>
                {data.total} bài, {data.studyDays} ngày có luyện
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X size={19} />
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {data ? (
            <ReportBody report={data} onClose={onClose} />
          ) : isError ? (
            <p className="py-6 text-sm text-rose-700 dark:text-rose-400">
              Không tải được báo cáo.{" "}
              <button type="button" onClick={() => refetch()} className="font-semibold underline underline-offset-2">
                Tải lại
              </button>
            </p>
          ) : (
            <div className="flex justify-center py-10">
              <Loader2 size={24} className="animate-spin text-slate-400" aria-label="Đang tải" />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
