"use client";

import { useQuery } from "@tanstack/react-query";

import { learningPathService } from "@/lib/api/services/learningPath.service";
import type { PracticeSkill } from "@/lib/learning-path/practiceLevel";
import { useAuthStore } from "@/stores/authStore";
import { RecommendationItemCard } from "./RecommendationItemCard";

/** One row: the list below holds the same items, so only the top few are repeated. */
const SHOWN = 4;

/** "Đề xuất cho bạn" on a skill page (F7.1): ranked for this learner, locked items with their reason. */
export function RecommendedForYou({ skill }: { skill: PracticeSkill }) {
  const { user } = useAuthStore();
  const enabled = user?.role === "STUDENT";
  const queryKey = ["learning-path-recommended", skill];
  const { data } = useQuery({
    queryKey,
    queryFn: () => learningPathService.getRecommended(skill),
    enabled,
    staleTime: 60_000,
  });
  if (!enabled || !data?.length) return null;

  return (
    <section aria-labelledby={`recommended-${skill}`}>
      <h2 id={`recommended-${skill}`} className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        Đề xuất cho bạn
      </h2>
      {/* Phones swipe one row; wider screens show the four side by side. */}
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-4">
        {data.slice(0, SHOWN).map((item) => (
          <li key={`${item.contentType}:${item.contentId}`} className="w-[78%] shrink-0 snap-start sm:w-auto">
            <RecommendationItemCard item={item} invalidateKeys={[queryKey, ["learning-path-today"]]} />
          </li>
        ))}
      </ul>
    </section>
  );
}
