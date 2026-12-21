"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Heart,
  Smile,
  Utensils,
  X,
  Loader2,
  ExternalLink,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { useAuthStore } from "@/stores/authStore";
import { useGamificationStore } from "@/stores/gamificationStore";
import { useChatAssistantStore } from "@/stores/chatAssistantStore";
import { gamificationService } from "@/lib/api/services/gamification.service";
import { TutorEntryButton, useTutorUnreadCount } from "./TutorEntryButton";
import { useCompanionPetRuntime } from "../useCompanionPetRuntime";
import { usePetRoam } from "../usePetRoam";
import { usePetDialogue } from "../usePetDialogue";
import { announceFeedReply } from "../petFeedReply";
import { usePetReply } from "../petReplyStore";
import { PetSpeechBubble } from "./PetSpeechBubble";
import {
  getPetVisualState,
  getPetStatusCopy,
  getPetSatietyState,
  canFeedPet,
  handleFeedFailure,
  getPetRecommendation,
  resolveFloatingPetUIState,
  FloatingPetUIState,
  petLevelProgress,
} from "../petLogic";
import { getSpeciesIdFromPetName, PET_SPECIES_LIST } from "../types";
import { CompanionPet2D } from "./CompanionPet2D";
import { isCompanionPetHidden } from "@/lib/pet/companionPetVisibility";
import { useCompanionPetStore } from "@/stores/companionPetStore";
import { useLevelUpStore } from "@/stores/levelUpStore";

/**
 * `button` is the small round avatar in the corner. `stage` (the dashboard) is
 * the pet itself, bigger and without the round frame, walking along the bottom
 * of the page from `md` up; below that it is the same avatar as everywhere else.
 */
type FloatingPetVariant = "button" | "stage";

const FloatingCompanionPetInner: React.FC<{ variant: FloatingPetVariant }> = ({ variant }) => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { isOpen: isTutorOpen } = useChatAssistantStore();

  const { isFocusMode, pet, balance, today, isLoading } = useCompanionPetRuntime();

  // Messages from an admin show as a number on the pet, the entry to the
  // tutor panel; opening the panel reads them.
  const unreadMessageCount = useTutorUnreadCount();

  // Floating UI state machine
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasDismissedMessage, setHasDismissedMessage] = useState(true);
  const [isJustFed, setIsJustFed] = useState(false);
  // The level-up pose comes from LevelUpWatcher, for feeding and study EXP alike.
  const isLevelUp = useLevelUpStore((state) => state.petLevelUp);
  const [ariaFeedback, setAriaFeedback] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // Derive daily quest recommendation
  const recommendation = useMemo(() => {
    return getPetRecommendation(today?.quests || []);
  }, [today?.quests]);

  const hasMessage = Boolean(recommendation) && !hasDismissedMessage && !isExpanded;

  // Resolve 4 discrete floating UI states
  const uiState: FloatingPetUIState = useMemo(() => {
    return resolveFloatingPetUIState({
      isFocusMode,
      isExpanded,
      hasMessage,
    });
  }, [isFocusMode, isExpanded, hasMessage]);

  // Derive pet species and emotional state
  const speciesId = useMemo(() => {
    return getSpeciesIdFromPetName(pet?.name);
  }, [pet?.name]);

  const speciesInfo = useMemo(() => {
    return PET_SPECIES_LIST.find((s) => s.id === speciesId) || PET_SPECIES_LIST[0];
  }, [speciesId]);

  const satiety = Math.min(100, Math.max(0, pet?.satiety ?? 80));
  // One name everywhere: the bubble and the panel used to disagree.
  const petDisplayName = speciesInfo.speciesName || pet?.name || "Bready";
  const feedCost = pet?.feedCost ?? 10;

  const { streak } = useGamificationStore();
  const todayQuests = useMemo(() => today?.quests ?? [], [today?.quests]);
  // The pet's answer to a feed (it replaces the "fed" toast).
  const { reply, clear: clearReply } = usePetReply();
  const {
    dialogue,
    isVisible: isDialogueVisible,
    dismiss: dismissDialogue,
  } = usePetDialogue({
    ready: !isLoading && Boolean(pet) && Boolean(today),
    // A line counts as said once the learner could see it in the bubble: the pet
    // is on screen and its panel (which covers the bubble) is closed.
    shown: !isFocusMode && !isTutorOpen && !isExpanded,
    userId: user?.id,
    dateKey: today?.dateKey,
    petName: petDisplayName,
    satietyState: pet ? (pet.satietyState ?? getPetSatietyState(satiety)) : undefined,
    balance,
    feedCost,
    lastFedAt: pet?.lastFedAt,
    streak,
    activitiesCount: today?.activities?.length ?? 0,
    quests: todayQuests,
    fullName: user?.profile?.fullName,
    speciesId,
    quiet: reply !== null,
  });
  // The pet speaks only in the bubble outside the panel (owner 2026-11-28 and
  // 2026-12-04). The thank-you after a feed comes first.
  const bubbleLine = reply ?? dialogue;

  // The avatar bounces when tapped.
  const [isBouncing, setIsBouncing] = useState(false);
  const triggerBounce = () => {
    setIsBouncing(true);
    setTimeout(() => setIsBouncing(false), 500);
  };

  const visualEmotion = useMemo(() => {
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

  // On the dashboard the pet walks along the bottom. It stands still while the
  // learner is reading its bubble or panel, points at it, or when it is too hungry.
  const [isHovering, setIsHovering] = useState(false);
  const isBubbleOpen = (reply !== null || isDialogueVisible) && !isExpanded;
  const roam = usePetRoam({
    enabled: variant === "stage",
    paused: isExpanded || isBubbleOpen || isHovering || isTutorOpen || isFocusMode || visualEmotion === "hungry",
  });
  const isStage = variant === "stage" && roam.roams;

  // Feed eligibility
  const feedEligibility = useMemo(() => {
    return canFeedPet(pet, balance);
  }, [pet, balance]);

  const satietyText = useMemo(() => {
    return getPetStatusCopy({
      petName: petDisplayName,
      satietyState: pet?.satietyState,
      satiety,
      health: pet?.health,
      happiness: pet?.happiness,
    });
  }, [petDisplayName, pet?.satietyState, satiety, pet?.health, pet?.happiness]);

  // Keyboard accessibility (Escape key closes popover or message)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isExpanded) {
          setIsExpanded(false);
        } else if (hasMessage) {
          setHasDismissedMessage(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, hasMessage]);

  // Outside click listener to close expanded popover
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (isExpanded && containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isExpanded]);

  // The panel is a modal bottom sheet on a phone: the page behind it stays still
  // (from sm it is a popover next to the pet and the page keeps scrolling).
  useEffect(() => {
    if (!isExpanded || window.matchMedia("(min-width: 640px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isExpanded]);

  // Authoritative Feed Mutation
  const feedMutation = useMutation({
    mutationFn: gamificationService.feedPet,
    onSuccess: (updatedPet) => {
      queryClient.invalidateQueries({ queryKey: ["my-pet", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["market-balance"] });
      queryClient.invalidateQueries({ queryKey: ["user-stats", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-today", user?.id] });

      const prevLevel = pet?.level ?? 1;
      const leveledUp = updatedPet.level > prevLevel;

      // The level-up toast and pose come from LevelUpWatcher once the pet refetches.
      if (!leveledUp) {
        setIsJustFed(true);
        setTimeout(() => setIsJustFed(false), 4000);
      }
      // The pet answers in its own voice instead of a toast (thanks, and what it
      // wants next); the panel closes so the bubble can be seen. The same text
      // goes to the screen-reader region.
      setIsExpanded(false);
      const replyText = announceFeedReply({
        petName: petDisplayName,
        before: pet,
        after: updatedPet,
        balanceBefore: balance,
        quests: todayQuests,
      });
      setAriaFeedback(leveledUp ? `Thú ảo đã lên Cấp ${updatedPet.level}! ${replyText}` : replyText);
    },
    onError: (err: any) => {
      const failure = handleFeedFailure(err, balance);
      setAriaFeedback(failure.errorMessage);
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

  // If focus mode or unauthenticated, HIDDEN state renders nothing
  if (uiState === "HIDDEN" || !user) {
    return null;
  }

  // The student pet is the single floating entry point. The tutor panel owns
  // the open state, so avoid rendering two floating controls at once.
  if (isTutorOpen) {
    return null;
  }

  const petName = petDisplayName;
  const level = pet?.level ?? 1;
  const health = Math.min(100, Math.max(0, pet?.health ?? 100));
  const happiness = Math.min(100, Math.max(0, pet?.happiness ?? 100));
  const exp = pet?.exp ?? 0;
  const expPercentage = petLevelProgress(exp, level).percent;

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "transform") roam.onWalkEnd();
      }}
      // A transform makes this the containing block of fixed children, so it is
      // only set where the panel is not a fixed bottom sheet (md and up).
      style={
        isStage
          ? { transform: `translateX(${-roam.offset}px)`, transition: `transform ${roam.durationMs}ms linear` }
          : undefined
      }
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3.5 md:bottom-6 md:right-6 lg:bottom-8 lg:right-8 z-[45]"
    >
      {/* Live Region for Screen Readers */}
      <div className="sr-only" role="status" aria-live="polite">
        {ariaFeedback}
      </div>

      {/* 1. INTERACTIVE SPEECH BUBBLE & ENGAGEMENT ENGINE */}
      <PetSpeechBubble
        dialogue={bubbleLine}
        isVisible={(reply !== null || isDialogueVisible) && !isExpanded}
        onDismiss={reply ? clearReply : dismissDialogue}
        onFeed={handleFeedClick}
        feedDisabled={feedMutation.isPending || !feedEligibility.allowed}
      />

      {/* 2. EXPANDED STATE: Full Popover Card (Desktop popover, Mobile-safe bottom sheet).
          From sm the card hangs above the pet, so its height is the window less the app
          header (81px), a gap, and what sits under it: the pet (56px), its margin (12px)
          and the offset of this corner (72px, 24px from md, 32px from lg). Taller than
          that, it slid under the header and its close button could not be reached. */}
      {uiState === "EXPANDED" && (
        <>
          {/* Mobile backdrop scrim */}
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 touch-none sm:hidden animate-in fade-in"
            onClick={() => setIsExpanded(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="floating-pet-dialog-title"
            className={`fixed inset-x-0 bottom-0 rounded-t-3xl bg-card dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl p-4 max-h-[78dvh] pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain z-50 animate-in slide-in-from-bottom duration-300 sm:inset-auto sm:absolute sm:bottom-full sm:right-0 sm:mb-3 sm:w-88 sm:rounded-2xl sm:border sm:border-slate-200 dark:sm:border-slate-800 sm:p-5 sm:max-h-[calc(100dvh-14.5rem)] ${isStage ? "md:max-h-[calc(100dvh-17.5rem)] lg:max-h-[calc(100dvh-18rem)]" : "md:max-h-[calc(100dvh-11.5rem)] lg:max-h-[calc(100dvh-12rem)]"} sm:pb-5 sm:animate-in sm:fade-in sm:zoom-in-95 sm:duration-200`}
          >
          {/* Header */}
          <div className="flex items-start justify-between pb-2.5 sm:pb-3 border-b border-slate-100 dark:border-slate-800 mb-3 sm:mb-3.5">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 flex items-center justify-center shrink-0">
                <CompanionPet2D speciesId={speciesId} state={visualEmotion} level={level} size="sm" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 id="floating-pet-dialog-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {petName}
                  </h3>
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/50 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/80">
                    Cấp {level}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mt-0.5">
                  {speciesInfo.title}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label="Đóng bảng thông tin thú ảo"
              className="size-8 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-center transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Level Progress & Stats Meters */}
          <div className="grid grid-cols-3 gap-x-3 gap-y-2.5 bg-slate-50/70 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 mb-3 sm:block sm:space-y-3 sm:p-3 sm:mb-3.5">
            {/* Level EXP */}
            <div className="col-span-3 sm:col-span-1">
              <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs font-medium mb-1">
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                  <TrendingUp size={12} className="text-amber-600 dark:text-amber-400" aria-hidden="true" /> Tiến trình cấp
                </span>
                <span className="text-amber-900 dark:text-amber-400 font-bold">{expPercentage}% ({exp} EXP)</span>
              </div>
              <div
                className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                role="progressbar"
                aria-valuenow={expPercentage}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Kinh nghiệm thú ảo"
              >
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${expPercentage}%` }}
                />
              </div>
            </div>

            {/* Health */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs font-medium mb-1">
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                  <Heart size={12} className="text-rose-500 fill-rose-500" aria-hidden="true" /> Sức khỏe
                </span>
                <span className="text-rose-700 dark:text-rose-400 font-bold">{health}%</span>
              </div>
              <div
                className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                role="progressbar"
                aria-valuenow={health}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Sức khỏe thú ảo"
              >
                <div
                  className="h-full rounded-full bg-rose-500 transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${health}%` }}
                />
              </div>
            </div>

            {/* Happiness */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs font-medium mb-1">
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                  <Smile size={12} className="text-amber-600 dark:text-amber-400" aria-hidden="true" /> Vui vẻ
                </span>
                <span className="text-amber-700 dark:text-amber-400 font-bold">{happiness}%</span>
              </div>
              <div
                className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                role="progressbar"
                aria-valuenow={happiness}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Độ vui vẻ thú ảo"
              >
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${happiness}%` }}
                />
              </div>
            </div>

            {/* Satiety */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs font-medium mb-1">
                <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                  <Utensils size={12} className="text-orange-500 dark:text-orange-400" aria-hidden="true" /> Độ no
                </span>
                <span className="text-orange-700 dark:text-orange-400 font-bold">{satiety}%</span>
              </div>
              <div
                className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden"
                role="progressbar"
                aria-valuenow={satiety}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Độ no thú ảo"
              >
                <div
                  className="h-full rounded-full bg-orange-500 transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${satiety}%` }}
                />
              </div>
            </div>
          </div>

          {/* Current Bánh Mì Balance */}
          <div className="flex items-center justify-between px-3 py-1.5 sm:py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-xs font-bold text-amber-900 dark:text-amber-300 mb-3 sm:mb-3.5">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Số dư Bánh Mì:</span>
            <span>{balance} Bánh Mì</span>
          </div>

          {/* Daily Quest Recommendation Card */}
          {recommendation && (
            <div className="p-2.5 sm:p-3 rounded-xl bg-card dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 mb-3 sm:mb-3.5 shadow-2xs">
              <span className="text-xs font-bold text-amber-800 dark:text-amber-400 block mb-1">
                Nhiệm vụ hôm nay
              </span>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                {recommendation.title}: {recommendation.description}
              </p>
              <Link
                href={recommendation.actionUrl}
                onClick={() => setIsExpanded(false)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-colors"
              >
                <span>{recommendation.actionLabel}</span>
                <ChevronRight size={13} aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Shared learning entry point: the pet opens the existing tutor panel. */}
          <TutorEntryButton onOpen={() => setIsExpanded(false)} className="mb-3 sm:mb-3.5" />

          {/* Feed Button & Satiety */}
          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleFeedClick}
              disabled={feedMutation.isPending || !feedEligibility.allowed}
              aria-label={`Cho thú ảo ăn, tiêu hao ${feedCost} Bánh Mì`}
              className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none ${
                feedEligibility.allowed
                  ? "bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60 cursor-not-allowed"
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

            {!feedEligibility.allowed && (pet?.satietyState === "FULL" || satiety >= 80) ? (
              <p className="text-center text-xs sm:text-sm leading-snug font-medium text-slate-600 dark:text-slate-400">{satietyText}</p>
            ) : balance < feedCost ? (
              <p className="text-center text-xs sm:text-sm leading-snug font-semibold text-rose-700 dark:text-rose-400">
                Cần {feedCost} Bánh Mì (Số dư: {balance})
              </p>
            ) : (
              <p className="text-center text-xs sm:text-sm leading-snug text-slate-600 dark:text-slate-400">
                Tiêu hao {feedCost} Bánh Mì • {satietyText} • EXP hôm nay {pet?.dailyRewardedFeedCount ?? 0}/{pet?.dailyRewardLimit ?? 3}
              </p>
            )}

            {/* Link to /pet */}
            <Link
              href="/pet"
              onClick={() => setIsExpanded(false)}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-card dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
            >
              <span>Vào trang quản lý thú ảo</span>
              <ExternalLink size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </>
      )}

      {/* 3. COLLAPSED STATE: 48px Semantic Avatar Button */}
      <motion.button
        type="button"
        onClick={() => {
          triggerBounce();
          setIsExpanded((prev) => !prev);
        }}
        animate={isBouncing ? { scale: [1, 1.15, 0.95, 1] } : { scale: 1 }}
        transition={
          isBouncing
            ? { duration: 0.45, type: "tween", ease: "easeInOut" }
            : { duration: 0.2 }
        }
        aria-expanded={isExpanded}
        aria-label={`Thú ảo đồng hành ${petName}, cấp ${level}.${
          unreadMessageCount > 0 ? ` ${unreadMessageCount} tin nhắn chưa đọc.` : ""
        } Nhấn để mở bảng tình trạng thú ảo.`}
        className={`relative flex items-center justify-center cursor-pointer active:scale-95 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none group ${
          isStage
            ? "size-36 rounded-3xl"
            : "size-12 sm:size-14 rounded-full bg-card dark:bg-slate-800 border-2 border-amber-300 dark:border-amber-700 shadow-md hover:shadow-lg hover:border-amber-400 transition-all"
        }`}
      >
        <CompanionPet2D
          speciesId={speciesId}
          state={visualEmotion}
          level={level}
          size={isStage ? "md" : "sm"}
          moving={roam.moving}
        />

        {/* Unread messages from an admin take the corner; else the quest dot. */}
        {unreadMessageCount > 0 ? (
          <span
            className={`absolute grid min-w-5 h-5 place-items-center rounded-full border-2 border-white bg-rose-600 px-1 text-[11px] font-bold leading-none text-white dark:border-slate-900 ${isStage ? "top-3 right-3" : "-top-1.5 -right-1.5"}`}
            aria-hidden="true"
          >
            {unreadMessageCount > 99 ? "99+" : unreadMessageCount}
          </span>
        ) : recommendation && (
          <span
            data-pet-dot="quest"
            className={`absolute size-4 bg-amber-500 border-2 border-white dark:border-slate-900 rounded-full flex items-center justify-center animate-pulse ${isStage ? "top-3 right-3" : "-top-1 -right-1"}`}
            aria-hidden="true"
          />
        )}
      </motion.button>
    </div>
  );
};

export const FloatingCompanionPet: React.FC = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const suppressed = useCompanionPetStore((s) => s.suppressed);
  if (suppressed || isCompanionPetHidden(pathname, searchParams.get("tab"))) return null;

  // The dashboard is where the pet lives: there it stands out and walks about.
  const variant: FloatingPetVariant = pathname === "/dashboard" || pathname === "/student-home" ? "stage" : "button";
  return <FloatingCompanionPetInner variant={variant} />;
};

export default FloatingCompanionPet;
