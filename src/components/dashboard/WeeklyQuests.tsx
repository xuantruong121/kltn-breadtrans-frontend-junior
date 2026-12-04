import { CheckCircle2 } from "lucide-react";

import { BreadCoinIcon } from "@/components/ui/BreadCoinIcon";
import type { WeeklyQuestItem } from "@/lib/api/services/gamification.service";

const UNIT = { WEEKLY_STUDY_DAYS: "ngày", WEEKLY_EXERCISES: "bài" } as const;

/** This week's two quests, under today's in the same card and the same ruled rows. */
export function WeeklyQuests({ quests }: { quests: WeeklyQuestItem[] }) {
  if (!quests.length) return null;

  return (
    <section aria-labelledby="weekly-quests-heading" className="mt-2 border-t border-slate-200 pt-5 dark:border-slate-800">
      <h2 id="weekly-quests-heading" className="text-xl font-black text-slate-900 dark:text-slate-100">
        Nhiệm vụ tuần này
      </h2>
      <ul className="mt-1 divide-y divide-slate-200 dark:divide-slate-800">
        {quests.map((quest) => {
          const done = Math.min(quest.currentValue, quest.targetValue);
          const percent = Math.round((done / quest.targetValue) * 100);
          return (
            <li key={quest.questId} className="flex items-start gap-3 py-4 last:pb-0">
              {quest.isCompleted ? (
                <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <span className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-slate-300 dark:border-slate-600" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100">{quest.title}</h3>
                    <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-400">{quest.description}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-black text-amber-800 dark:text-amber-300">
                    <BreadCoinIcon size={14} />+{quest.rewardBanh} Bánh Mì
                  </span>
                </div>
                <div className="mt-2.5 space-y-1">
                  <div className="flex justify-between text-sm font-semibold text-slate-600 dark:text-slate-400">
                    <span>
                      Tiến độ:{" "}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {done}/{quest.targetValue} {UNIT[quest.type]}
                      </strong>
                    </span>
                    <span>{percent}%</span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Tiến độ nhiệm vụ: ${quest.title}`}
                  >
                    <div
                      className={`h-full rounded-full ${quest.isCompleted ? "bg-emerald-500" : "bg-blue-600"}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
