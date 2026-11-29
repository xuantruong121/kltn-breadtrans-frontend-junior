"use client";

import React, { useState, useMemo } from "react";
import { PetSpeechLine } from "./PetSpeechLine";
import { announceFeedReply } from "../petFeedReply";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PawPrint,
  Utensils,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/stores/authStore";
import { gamificationService, Pet } from "@/lib/api/services/gamification.service";
import axiosClient from "@/lib/api/axiosClient";
import { getSpeciesIdFromPetName, PET_SPECIES_LIST } from "../types";
import {
  getPetVisualState,
  getPetStatusCopy,
  canFeedPet,
  handleFeedFailure,
  petLevelProgress,
} from "../petLogic";
import { CompanionPet2D } from "./CompanionPet2D";
import { TutorEntryButton } from "./TutorEntryButton";
import { useLevelUpStore } from "@/stores/levelUpStore";

interface DashboardCompanionCardProps {
  className?: string;
}

export const DashboardCompanionCard: React.FC<DashboardCompanionCardProps> = ({
  className = "",
}) => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const [isJustFed, setIsJustFed] = useState(false);
  // The level-up pose comes from LevelUpWatcher, for feeding and study EXP alike.
  const isLevelUp = useLevelUpStore((state) => state.petLevelUp);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // 1. Fetch current Pet data from backend (authoritative)
  const {
    data: pet,
    isLoading: isPetLoading,
    isError: isPetError,
    refetch: refetchPet,
  } = useQuery<Pet | null>({
    queryKey: ["my-pet", user?.id],
    queryFn: gamificationService.getMyPet,
    enabled: !!user?.id,
  });

  // 2. Fetch authoritative Bánh Mì balance
  const { data: balanceData } = useQuery<{ totalBanh: number }>({
    queryKey: ["market-balance"],
    queryFn: async (): Promise<{ totalBanh: number }> => {
      const res = (await axiosClient.get("/market/currency/balance")) as any;
      return res ?? { totalBanh: 0 };
    },
    enabled: !!user?.id,
  });

  const userBalance = balanceData?.totalBanh ?? 0;

  // Derive species information
  const speciesId = useMemo(() => {
    return getSpeciesIdFromPetName(pet?.name);
  }, [pet?.name]);

  const speciesInfo = useMemo(() => {
    return PET_SPECIES_LIST.find((s) => s.id === speciesId) || PET_SPECIES_LIST[0];
  }, [speciesId]);

  // Feed eligibility strictly from backend metadata
  const feedCost = pet?.feedCost ?? 10;
  const feedEligibility = useMemo(() => {
    return canFeedPet(pet, userBalance);
  }, [pet, userBalance]);

  const satiety = Math.min(100, Math.max(0, pet?.satiety ?? 80));
  const levelProgress = petLevelProgress(pet?.exp, pet?.level);
  const petDisplayName = pet?.name || speciesInfo.speciesName || "Bready";
  const satietyText = useMemo(() => {
    return getPetStatusCopy({
      petName: petDisplayName,
      satietyState: pet?.satietyState,
      satiety,
      health: pet?.health,
      happiness: pet?.happiness,
    });
  }, [petDisplayName, pet?.satietyState, satiety, pet?.health, pet?.happiness]);

  // Visual pose state
  const visualState = useMemo(() => {
    return getPetVisualState({
      health: pet?.health,
      happiness: pet?.happiness,
      satiety,
      canFeed: pet?.canFeed,
      satietyState: pet?.satietyState,
      isJustFed,
      isLevelUp,
    });
  }, [pet?.health, pet?.happiness, satiety, pet?.canFeed, pet?.satietyState, isJustFed, isLevelUp]);

  // Feed Pet Mutation
  const feedMutation = useMutation({
    mutationFn: gamificationService.feedPet,
    onSuccess: (updatedPet) => {
      // Invalidate authoritative queries
      queryClient.invalidateQueries({ queryKey: ["my-pet", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["user-stats", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-today", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["market-balance"] });

      const prevLevel = pet?.level ?? 1;
      const leveledUp = updatedPet.level > prevLevel;

      // The level-up toast and pose come from LevelUpWatcher once the pet refetches.
      if (!leveledUp) {
        setIsJustFed(true);
        setTimeout(() => setIsJustFed(false), 4000);
      }
      // The pet answers in the card instead of a toast.
      const replyText = announceFeedReply({
        petName: speciesInfo.speciesName || petDisplayName,
        before: pet,
        after: updatedPet,
        balanceBefore: userBalance,
      });
      setStatusFeedback(leveledUp ? `Thú ảo đã lên Cấp ${updatedPet.level}! ${replyText}` : replyText);
    },
    onError: (err: any) => {
      const failure = handleFeedFailure(err, userBalance);
      setStatusFeedback(failure.errorMessage);
      toast.error(failure.errorMessage);
    },
  });

  const handleFeedClick = () => {
    if (!feedEligibility.allowed) {
      if (feedEligibility.reason) {
        toast.error(feedEligibility.reason);
      }
      return;
    }
    feedMutation.mutate();
  };

  return (
    <aside
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs flex flex-col space-y-4 h-fit ${className}`}
      aria-label="Thẻ thông tin thú ảo đồng hành"
    >
      {/* Accessible live region for feeding status */}
      <div className="sr-only" role="status" aria-live="polite">
        {statusFeedback}
      </div>

      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <PawPrint size={16} className="text-rose-500" aria-hidden="true" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Thú ảo đồng hành
          </h3>
        </div>
        {pet && (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            Cấp {pet.level}
          </span>
        )}
      </div>

      {/* Body States */}
      {isPetLoading ? (
        /* Loading Skeleton */
        <div className="space-y-4 animate-pulse" role="status" aria-label="Đang tải dữ liệu thú ảo">
          <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <div className="size-16 rounded-xl bg-slate-200 dark:bg-slate-700 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>
          <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="h-11 rounded-xl bg-slate-200 dark:bg-slate-700" />
        </div>
      ) : isPetError ? (
        /* Error State */
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 text-center space-y-2.5">
          <AlertCircle size={20} className="mx-auto text-rose-500" aria-hidden="true" />
          <p className="text-sm font-bold text-rose-900 dark:text-rose-300">Không thể tải thông tin thú ảo</p>
          <button
            type="button"
            onClick={() => refetchPet()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : !pet ? (
        /* Empty State */
        <div className="rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-5 text-center space-y-3">
          <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <PawPrint size={22} aria-hidden="true" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Chưa có thú ảo đồng hành</h4>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Chọn một người bạn đồng hành 2D để rèn luyện tiếng Anh mỗi ngày và nhận buff học tập.
            </p>
          </div>
          <Link
            href="/pet"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
          >
            <span>Nhận thú ảo ngay</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        /* Real Pet Content */
        <div className="space-y-4">
          {/* Top Pet Hero Display */}
          <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <div className="shrink-0">
              <CompanionPet2D
                speciesId={speciesId}
                state={visualState}
                level={pet.level}
                size="sm"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {speciesInfo.speciesName || pet.name}
                </h4>
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mt-0.5">
                {speciesInfo.title || "Bạn đồng hành học tập"}
              </p>

              {/* Status Indicator */}
              <div className="mt-1.5 flex items-center gap-1.5">
                <span
                  className={`size-2 rounded-full ${
                    feedEligibility.allowed
                      ? "bg-emerald-500"
                      : "bg-slate-400 dark:bg-slate-600"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {feedEligibility.allowed
                    ? "Có thể cho ăn"
                    : !feedEligibility.allowed && (pet.satietyState === "FULL" || satiety >= 80)
                      ? "Đang no"
                      : "Chưa thể cho ăn"}
                </span>
              </div>
            </div>
          </div>

          <PetSpeechLine satietyState={pet.satietyState} balance={userBalance} feedCost={feedCost} />

          {/* Level progress and the three stats, compact (owner 2026-11-29): how EXP is earned is not spelled out here */}
          <div className="space-y-3 rounded-xl border border-slate-200/60 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-900/80">
            {/* Level progress: EXP inside the current level (1,000 EXP a level) */}
            <div>
              <div className="mb-1 flex justify-between text-xs font-medium">
                <span className="text-slate-600 dark:text-slate-300">Lên Cấp {levelProgress.nextLevel}</span>
                <span className="font-bold text-amber-700 dark:text-amber-400">
                  {levelProgress.expInLevel}/{levelProgress.expPerLevel} EXP
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700"
                role="progressbar"
                aria-valuenow={levelProgress.expInLevel}
                aria-valuemin={0}
                aria-valuemax={levelProgress.expPerLevel}
                aria-label={`Tiến trình lên Cấp ${levelProgress.nextLevel}`}
              >
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${levelProgress.percent}%` }}
                />
              </div>
            </div>

            {/* Health, happiness and satiety in one row */}
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: "Sức khỏe", aria: "Sức khỏe thú ảo", value: pet.health, text: "text-rose-600 dark:text-rose-400", fill: "bg-rose-500" },
                { label: "Vui vẻ", aria: "Độ vui vẻ thú ảo", value: pet.happiness, text: "text-amber-600 dark:text-amber-400", fill: "bg-amber-500" },
                { label: "Độ no", aria: "Độ no thú ảo", value: satiety, text: "text-orange-600 dark:text-orange-400", fill: "bg-orange-500" },
              ].map((stat) => (
                <div key={stat.label} className="min-w-0">
                  <div className="mb-1 flex justify-between gap-1 text-xs font-medium">
                    <span className="truncate text-slate-600 dark:text-slate-300">{stat.label}</span>
                    <span className={`font-bold ${stat.text}`}>{stat.value}%</span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700"
                    role="progressbar"
                    aria-valuenow={stat.value}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={stat.aria}
                  >
                    <div
                      className={`h-full rounded-full ${stat.fill} transition-all duration-300 motion-reduce:transition-none`}
                      style={{ width: `${Math.min(100, Math.max(0, stat.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Passive Buff Note */}
          {speciesInfo.buff && (
            <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/60 border border-amber-200/60 dark:border-amber-800/80 text-xs text-amber-900 dark:text-amber-300">
              <span className="font-bold">Đặc điểm:</span> {speciesInfo.buff}
            </div>
          )}

          {/* Feed Action Panel */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleFeedClick}
              disabled={feedMutation.isPending || !feedEligibility.allowed}
              aria-label={`Cho thú ảo ăn, tiêu tốn ${feedCost} Bánh Mì`}
              className={`w-full inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none ${
                feedEligibility.allowed
                  ? "bg-amber-600 hover:bg-amber-700 text-white shadow-xs active:scale-[0.98]"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed"
              }`}
            >
              {feedMutation.isPending ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                  <span>Đang cho ăn...</span>
                </>
              ) : (
                <>
                  <Utensils size={15} aria-hidden="true" />
                  <span>Cho ăn ({feedCost} Bánh Mì)</span>
                </>
              )}
            </button>

            {/* Satiety or Requirement Message */}
            {!feedEligibility.allowed && (pet.satietyState === "FULL" || satiety >= 80) ? (
              <p className="text-center text-sm font-medium text-slate-600 dark:text-slate-400">{satietyText}</p>
            ) : userBalance < feedCost ? (
              <p className="text-center text-sm font-semibold text-rose-700 dark:text-rose-400">
                Cần {feedCost} Bánh Mì (Hiện có: {userBalance})
              </p>
            ) : (
              <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                Tiêu hao {feedCost} Bánh Mì • {satietyText} • EXP hôm nay {pet.dailyRewardedFeedCount ?? 0}/{pet.dailyRewardLimit ?? 3}
              </p>
            )}

            {/* The floating pet is hidden on this page, so its tutor entry lives here. */}
            <TutorEntryButton />

            {/* Link to Full Pet Room */}
            <Link
              href="/pet"
              className="w-full inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
            >
              <span>Xem chi tiết thú ảo</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </aside>
  );
};
