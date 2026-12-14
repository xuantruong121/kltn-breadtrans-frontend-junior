"use client";

import { RecommendedForYou } from "@/components/learning-path/RecommendedForYou";
import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
  Mic,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  speakingService,
  type SpeakingExercise,
  type SpeakingPracticeSetSummary,
} from "@/lib/api/services/speaking.service";
import { Pagination } from "@/components/ui";
import { CATALOG_PAGE_SIZES } from "@/lib/practice/catalogPage";
import { PracticeLoadingScreen } from "@/components/practice/PracticeLoadingScreen";
import { userService, type UserSkillsSummaryResponse } from "@/lib/api/services/user.service";
import { useAuthStore } from "@/stores/authStore";
import { AuthGateModal } from "@/components/auth/AuthGateModal";
import { PremiumContentPaywallModal } from "@/components/subscription/PremiumContentPaywallModal";
import { LevelLockDialog } from "@/components/practice/LevelLockDialog";
import { levelLockOf, type LevelLock } from "@/lib/learning-path/levelLock";
import { PracticeCard, type PracticeExerciseItem } from "@/components/speaking/PracticeCard";
import { resumeExerciseId } from "@/components/speaking/practiceCardLogic";
import { CatalogHeader } from "@/components/practice/CatalogHeader";
import { dropRepeatedDescriptions } from "@/lib/practice/repeatedDescriptions";
import { PracticeCatalogFilters } from "@/components/practice/PracticeCatalogFilters";
import {
  DEFAULT_CATALOG_SORT,
  matchesDifficultyFilter,
  matchesStatusFilter,
  sortByLevel,
  type CatalogSort,
  type DifficultyFilter,
  type LearningStatus,
  type StatusFilter,
} from "@/lib/practice/catalogFilters";
import { presentSpeakingProgress } from "@/lib/speaking/speakingExperienceLogic";
import { ALL_TRACKS, inTrackChip, trackChips, tracksMatchSearch } from "@/lib/speaking/trackChips";
import { unlockPlanFor } from "@/modules/subscription/practicePlan";
import { speakingSetDisplayTitle, withoutLevelPhrase } from "@/lib/catalog/displayTitles";

type SpeakingPracticeSetCard = SpeakingExercise & {
  practiceSet: SpeakingPracticeSetSummary;
  isSpotlight?: boolean;
};

/** A set's level is its practice set level, the same one access uses. */
const speakingLevelOf = (set: SpeakingPracticeSetCard) => set.practiceLevel;

/** Completed exercises of a set, from persisted graded submissions. */
function speakingSetStatus(set: SpeakingPracticeSetCard): LearningStatus {
  if (set.isCompleted) return "COMPLETED";
  return set.practiceSet.completedCount > 0 ? "IN_PROGRESS" : "NOT_STARTED";
}

export default function SpeakingExercisesPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyFilter>("ALL");
  // A Lĩnh vực chip; Phân loại folded into Lĩnh vực (owner 2026-11-21).
  const [selectedTrack, setSelectedTrack] = useState<string>(ALL_TRACKS);
  const [sortOrder, setSortOrder] = useState<CatalogSort>(DEFAULT_CATALOG_SORT);
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [launchingExerciseId, setLaunchingExerciseId] = useState<number | null>(null);
  const [launchingPracticeSetKey, setLaunchingPracticeSetKey] = useState<string | null>(null);
  const [authGate, setAuthGate] = useState<{
    open: boolean;
    exerciseId?: number;
    title?: string;
    practiceSetKey?: string;
  }>({ open: false });
  const [paywallExercise, setPaywallExercise] = useState<PracticeExerciseItem | null>(null);
  const [levelLock, setLevelLock] = useState<LevelLock | null>(null);

  // Keyboard shortcut Ctrl+K / Cmd+K to focus search dock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!launchingExerciseId) return;

    let animId2: number;

    const animId1 = requestAnimationFrame(() => {
      animId2 = requestAnimationFrame(() => {
        const query = launchingPracticeSetKey
          ? `?set=${encodeURIComponent(launchingPracticeSetKey)}`
          : "";
        router.push(`/speaking/${launchingExerciseId}${query}`);
      });
    });

    return () => {
      cancelAnimationFrame(animId1);
      if (animId2) cancelAnimationFrame(animId2);
    };
  }, [launchingExerciseId, launchingPracticeSetKey, router]);

  const { data: exercises, isLoading, isError, refetch } = useQuery<SpeakingExercise[]>({
    queryKey: ["speaking-exercises"],
    queryFn: async () => {
      const res: any = await speakingService.getExercises();
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  const { data: skillProgress } = useQuery<UserSkillsSummaryResponse>({
    queryKey: ["user-skills-summary", user?.id],
    queryFn: userService.getSkillProgress,
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const speakingProgress = skillProgress?.skills.find((item) => item.skill === "SPEAKING");

  // Owner 2026-11-13: the set cards show no score, so the learner's
  // submissions are not loaded here.
  const practiceSets = useMemo<SpeakingPracticeSetCard[]>(() => {
    if (!exercises) return [];
    const byKey = new Map<string, SpeakingExercise[]>();
    for (const exercise of exercises) {
      const key = exercise.practiceSet?.key ?? `legacy-${exercise.id}`;
      byKey.set(key, [...(byKey.get(key) ?? []), exercise]);
    }

    const sets = Array.from(byKey.values()).map((items) => {
      const orderedItems = items.slice().sort(
        (a, b) =>
          (a.order ?? Number.MAX_SAFE_INTEGER) -
            (b.order ?? Number.MAX_SAFE_INTEGER) ||
          a.id - b.id,
      );
      const first = orderedItems[0];
      const summary = first.practiceSet ?? {
        key: `legacy-${first.id}`,
        title: first.title,
        description: first.description,
        tracks: [],
        exerciseCount: 1,
        completedCount: first.isCompleted ? 1 : 0,
        exerciseIds: orderedItems.map((item) => item.id),
        difficultyLabel: first.difficulty,
        position: 1,
        isCompleted: Boolean(first.isCompleted),
      };

      const setTitle = speakingSetDisplayTitle(summary.key, summary.title);
      return {
        ...first,
        title: setTitle,
        description: summary.description ? withoutLevelPhrase(summary.description) : summary.description,
        difficulty: summary.difficultyLabel,
        isCompleted: summary.isCompleted,
        practiceSet: { ...summary, title: setTitle },
        // "Tiếp tục" goes on where the learner stopped.
        resumeId: resumeExerciseId(orderedItems),
        taskTypes: orderedItems.map((item) => item.taskType),
      };
    });
    // The card reads its set's description too: both must drop together.
    return dropRepeatedDescriptions(sets).map((set) => ({
      ...set,
      practiceSet: { ...set.practiceSet, description: set.description ?? "" },
    }));
  }, [exercises]);

  // "Tất cả" and each Lĩnh vực with a published set, in the admins' order.
  const chips = useMemo(
    () =>
      trackChips(
        practiceSets.map((set) => ({
          tracks: set.practiceSet.tracks,
          publicationStatus: set.publicationStatus,
        })),
      ),
    [practiceSets],
  );

  // Count completed
  const completedCount = useMemo(() => {
    if (!practiceSets) return 0;
    return practiceSets.filter((ex) => Boolean(ex.isCompleted)).length;
  }, [practiceSets]);

  // Compound Filter & Sort Pipeline
  const filteredAndSortedExercises = useMemo(() => {
    if (!practiceSets) return [];

    const list = practiceSets.filter((ex) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        ex.title?.toLowerCase().includes(q) ||
        ex.targetText?.toLowerCase().includes(q) ||
        ex.translation?.toLowerCase().includes(q) ||
        tracksMatchSearch(ex.practiceSet.tracks, q);

      const matchDifficulty = matchesDifficultyFilter(
        speakingLevelOf(ex),
        selectedDifficulty,
      );

      const matchTrack = inTrackChip({ tracks: ex.practiceSet.tracks }, selectedTrack);

      const matchStatus = matchesStatusFilter(
        speakingSetStatus(ex),
        selectedStatus,
      );

      return matchSearch && matchDifficulty && matchTrack && matchStatus;
    });

    // Sorted over every set before pagination slices a page.
    const sorted = sortByLevel(list, sortOrder, speakingLevelOf);

    // Tag the first uncompleted or in-progress item as Spotlight
    let spotlightAssigned = false;
    return sorted.map((item) => {
      const isDone = Boolean(item.isCompleted);
      if (!isDone && !item.isLocked && !item.isLevelLocked && !spotlightAssigned) {
        spotlightAssigned = true;
        return { ...item, isSpotlight: true };
      }
      return item;
    });
  }, [
    practiceSets,
    searchTerm,
    selectedDifficulty,
    selectedTrack,
    selectedStatus,
    sortOrder,
  ]);

  const totalPages = Math.ceil(filteredAndSortedExercises.length / pageSize);
  const paginatedExercises = useMemo(() => {
    return filteredAndSortedExercises.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize,
    );
  }, [filteredAndSortedExercises, currentPage, pageSize]);

  const handleStartExercise = (
    exercise: SpeakingExercise & { practiceSet?: SpeakingPracticeSetSummary; resumeId?: number },
  ) => {
    if (!user) {
      setAuthGate({
        open: true,
        exerciseId: exercise.id,
        title: exercise.title,
        practiceSetKey: exercise.practiceSet?.key,
      });
      return;
    }
    if (launchingExerciseId) return;
    setLaunchingPracticeSetKey(exercise.practiceSet?.key ?? null);
    setLaunchingExerciseId(exercise.resumeId ?? exercise.id);
  };

  if (launchingExerciseId) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center py-12">
        <PracticeLoadingScreen skill="speaking" className="max-w-4xl" />
      </div>
    );
  }

  const progressPresentation = presentSpeakingProgress(
    speakingProgress,
    completedCount,
  );

  return (
    <div className="space-y-6 pb-20 pt-2">
      <CatalogHeader
        title="Luyện nói"
        description="Đọc, trả lời và được chấm phát âm."
        done={progressPresentation.completedItems}
        total={progressPresentation.totalItems}
        unit="bài"
      />

      {/* Unified Modern Filter Dock */}
      <RecommendedForYou skill="SPEAKING" />

      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs sm:p-5 space-y-4">
        {/* Row 1: Search Input (with Ctrl+K / Cmd+K badge and clear button) & Lĩnh vực Chips */}
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 lg:min-w-64 lg:max-w-md">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Tìm bài nói, câu mẫu..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="min-h-11 w-full rounded-xl border border-slate-300/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/90 pl-10.5 pr-20 text-sm font-medium text-slate-900 dark:text-slate-100 transition-all duration-150 placeholder:text-slate-500 dark:placeholder:text-slate-400 placeholder:font-normal focus:border-teal-600 dark:focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-teal-500/20 focus:outline-hidden shadow-2xs"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchTerm ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="flex size-6 items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer dark:text-slate-400"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block rounded-md border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-xs font-mono font-bold text-slate-600 dark:text-slate-400 shadow-2xs">
                  ⌘K
                </kbd>
              )}
            </div>
          </div>

          {/* Lĩnh vực chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:flex-wrap lg:pb-0">
            {chips.map((chip) => (
              <button
                key={chip.code}
                type="button"
                aria-pressed={selectedTrack === chip.code}
                onClick={() => {
                  setSelectedTrack(chip.code);
                  setCurrentPage(1);
                }}
                className={`min-h-9 rounded-xl px-3 text-xs font-black transition whitespace-nowrap cursor-pointer ${
                  selectedTrack === chip.code
                    ? "bg-teal-700 text-white shadow-2xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>
        </div>

        <PracticeCatalogFilters
          difficulty={selectedDifficulty}
          onDifficultyChange={(value) => {
            setSelectedDifficulty(value);
            setCurrentPage(1);
          }}
          sort={sortOrder}
          onSortChange={(value) => {
            setSortOrder(value);
            setCurrentPage(1);
          }}
          status={selectedStatus}
          onStatusChange={(value) => {
            setSelectedStatus(value);
            setCurrentPage(1);
          }}
          statusOptions={user ? ["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] : []}
          resultCount={filteredAndSortedExercises.length}
          itemNoun="bộ luyện nói"
          onReset={() => {
            setSearchTerm("");
            setSelectedDifficulty("ALL");
            setSelectedTrack(ALL_TRACKS);
            setSortOrder(DEFAULT_CATALOG_SORT);
            setSelectedStatus("ALL");
            setCurrentPage(1);
          }}
        />
      </section>

      {/* Catalog Results Grid */}
      <section>
        {isLoading ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <Loader2 size={32} className="animate-spin text-teal-600" aria-hidden="true" />
            <p className="mt-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              Đang tải danh sách bài luyện nói...
            </p>
          </div>
        ) : isError ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 p-8 text-center dark:border-rose-900/60 dark:bg-rose-950/20">
            <p className="text-sm font-bold text-rose-800 dark:text-rose-200">
              Không thể tải danh sách bài luyện nói.
            </p>
            <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
              Kiểm tra kết nối mạng rồi thử lại.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-xs font-bold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200 dark:hover:bg-rose-950/40"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        ) : filteredAndSortedExercises.length > 0 ? (
          <div className="space-y-6">
            <div className="grid gap-5 grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {paginatedExercises.map((exercise) => (
                <PracticeCard
                  key={exercise.id}
                  exercise={exercise}
                  isAuthenticated={Boolean(user)}
                  onOpenAuthGate={(ex) =>
                    setAuthGate({
                      open: true,
                      exerciseId: ex.id,
                      title: ex.title,
                      practiceSetKey: ex.practiceSet?.key,
                    })
                  }
                  onOpenPaywall={(ex) => setPaywallExercise(ex)}
                  onOpenLevelLock={(ex) => setLevelLock(levelLockOf("SPEAKING", ex))}
                  onStart={handleStartExercise}
                  isLaunching={Boolean(launchingExerciseId)}
                />
              ))}
            </div>

            <div className="pt-2">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredAndSortedExercises.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                pageSizeOptions={CATALOG_PAGE_SIZES}
                alwaysShow
              />
            </div>
          </div>
        ) : (
          /* Graceful Informative Empty State with Reset Filter Action */
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-12 text-center">
            <Mic size={36} className="mx-auto text-slate-500 dark:text-slate-400 mb-3" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200">
              {selectedDifficulty !== "ALL"
                ? "Không tìm thấy bộ luyện phù hợp với mức độ này."
                : "Không tìm thấy bài luyện nói phù hợp"}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {selectedDifficulty !== "ALL"
                ? "Thử chọn mức độ khác hoặc đặt lại bộ lọc để khám phá các bài luyện có sẵn."
                : "Hãy thử chọn bộ lọc khác hoặc tìm kiếm với từ khóa khác."}
            </p>
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setSelectedDifficulty("ALL");
                  setSearchTerm("");
                  setSelectedTrack(ALL_TRACKS);
                  setSelectedStatus("ALL");
                  setCurrentPage(1);
                }}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                <RotateCcw size={14} aria-hidden="true" />
                Xóa bộ lọc
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Guest AuthGateModal */}
      <AuthGateModal
        isOpen={authGate.open}
        onClose={() => setAuthGate({ open: false })}
        targetLabel={authGate.title ? `bài luyện nói"${authGate.title}"` : "bài luyện nói này"}
        targetRoute={
          authGate.exerciseId
            ? `/speaking/${authGate.exerciseId}${
                authGate.practiceSetKey
                  ? `?set=${encodeURIComponent(authGate.practiceSetKey)}`
                  : ""
              }`
            : "/speaking"
        }
        onOpenLogin={() => router.push("/login")}
        onOpenRegister={() => router.push("/register")}
      />

      <LevelLockDialog lock={levelLock} onClose={() => setLevelLock(null)} />

      {/* Paywall Modal */}
      <PremiumContentPaywallModal
        isOpen={Boolean(paywallExercise)}
        onClose={() => setPaywallExercise(null)}
        skillType="SPEAKING"
        requiredPlan={unlockPlanFor("SPEAKING", paywallExercise?.requiredPlan)}
        itemTitle={paywallExercise?.title}
      />
    </div>
  );
}
