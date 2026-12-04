"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { learningPathService } from "@/lib/api/services/learningPath.service";
import { grammarDisplayTitle } from "@/lib/catalog/displayTitles";
import { PRACTICE_LEVEL_LABEL } from "@/lib/learning-path/practiceLevel";
import { useAuthStore } from "@/stores/authStore";

/** "Đề xuất cho bạn" on the grammar tab: up to four topics ranked for this learner. */
export function GrammarRecommended({ onStart }: { onStart: (topicId: number) => void }) {
  const { user } = useAuthStore();
  const enabled = user?.role === "STUDENT";
  const { data } = useQuery({
    queryKey: ["learning-path-grammar"],
    queryFn: learningPathService.getRecommendedGrammar,
    enabled,
    // Coming back from a topic remounts this: the new result must count.
    staleTime: 0,
  });
  if (!enabled || !data?.length) return null;

  return (
    <section aria-labelledby="recommended-grammar">
      <h2 id="recommended-grammar" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        Đề xuất cho bạn
      </h2>
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-4">
        {data.map((topic) => {
          const title = grammarDisplayTitle(topic.id, topic.title);
          return (
            <li
              key={topic.id}
              className="flex w-[78%] shrink-0 snap-start flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:w-auto"
            >
              <div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{PRACTICE_LEVEL_LABEL[topic.level]}</p>
                <h3 className="mt-1 text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">{title}</h3>
                {topic.reasons.map((reason) => (
                  <p key={reason} className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {reason}
                  </p>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onStart(topic.id)}
                aria-label={`Luyện chủ đề ${title}`}
                className="mt-4 inline-flex min-h-10 items-center gap-1.5 self-end rounded-xl bg-blue-600 px-3.5 text-sm font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Luyện
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
