import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, PlayCircle, RotateCcw, Lock } from "lucide-react";
import type { VocabTopic } from "@/lib/api/services/vocab.service";
import { PremiumVocabPaywallModal } from "@/components/subscription/PremiumVocabPaywallModal";
import {
  getDeckStatus,
  getDeckCtaText,
  getDeckBadgeInfo,
  deckHref,
  dueWordsIn,
  computeDeckProgress,
  FlashcardDeckStatus,
} from "../flashcardLogic";
import { isVocabTopicLocked } from "@/modules/subscription/planLogic";
import { deckLevelLabel } from "../flashcardLogic";

export interface FlashcardDeckCardProps {
  topic: VocabTopic;
}

export const FlashcardDeckCard: React.FC<FlashcardDeckCardProps> = ({ topic }) => {
  const [showPaywall, setShowPaywall] = useState(false);
  const isLocked = isVocabTopicLocked(topic);
  const status: FlashcardDeckStatus = getDeckStatus(topic);
  const dueWords = dueWordsIn(topic);
  const badge = getDeckBadgeInfo(status, dueWords);
  const ctaText = isLocked ? "Mở khóa với Plus" : getDeckCtaText(status);
  const progress = computeDeckProgress(topic.learnedCount, topic.totalWords);

  return (
    <article
      data-testid="flashcard-deck-card"
      data-status={status}
      className={`group relative flex flex-col justify-between rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-blue-300/80 dark:hover:border-blue-800/80 ${
        status === "REVIEW_DUE"
          ? "bg-amber-50/20 border-amber-300/80 dark:border-amber-800/80"
          : status === "COMPLETED"
            ? "border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-400"
            : "border-slate-200/80 dark:border-slate-800"
      }`}
    >
      {/* ── Top Row: level and category, then the status when it adds something ── */}
      <div>
        <div className="flex min-h-7 items-center justify-between gap-2">
          <p className="min-w-0 line-clamp-2 text-sm leading-5 text-slate-600 dark:text-slate-400">
            {[deckLevelLabel(topic.level), topic.categoryName || "Từ vựng"].filter(Boolean).join(" · ")}
          </p>
          {isLocked ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              <Lock size={12} aria-hidden="true" />
              <span>Plus</span>
            </span>
          ) : badge.variant === "due" || badge.variant === "completed" ? (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                badge.variant === "due"
                  ? "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              }`}
            >
              {badge.variant === "completed" && (
                <CheckCircle2 size={12} className="stroke-[2.5] text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              )}
              {badge.text}
            </span>
          ) : null}
        </div>

        {/* ── Deck Title ──────────────────────────────────────────────── */}
        <h2 className="mt-2 line-clamp-2 min-h-[2.75rem] text-[17px] font-bold leading-snug tracking-tight text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
          {topic.title}
        </h2>
        {topic.description && (
          <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{topic.description}</p>
        )}
      </div>

      {/* ── Bottom Section: Progress & CTA ──────────────────────────── */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-400">Đã thuộc</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">{progress.progressText}</span>
        </div>

        {/* Linear progress bar */}
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={progress.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Tiến độ ${topic.title}: ${progress.percentage}%`}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              status === "COMPLETED"
                ? "bg-emerald-500"
                : progress.percentage > 0
                ? "bg-blue-500"
                : "bg-slate-200 dark:bg-slate-700"
            }`}
            style={{ width: `${Math.max(progress.displayPercent, progress.percentage > 0 ? 5 : 0)}%` }}
          />
        </div>

        {/* Action CTA — Vibrant, Energetic, NO BLACK, NO ORANGE */}
        {isLocked ? (
          <button
            type="button"
            onClick={() => setShowPaywall(true)}
            className="mt-4 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Lock size={14} aria-hidden="true" />
            <span>Mở khóa với Plus</span>
          </button>
        ) : (
          <Link
            href={deckHref(topic.id, status)}
            className="mt-4 block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
          >
            <span
              className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all active:scale-[0.98] ${
                status === "COMPLETED"
                  ? "border border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 shadow-2xs"
                  : "bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/25 hover:shadow-md hover:shadow-blue-500/35"
              }`}
            >
              {status === "COMPLETED" || status === "REVIEW_DUE" ? (
                <RotateCcw size={16} aria-hidden="true" />
              ) : (
                <PlayCircle size={16} aria-hidden="true" />
              )}
              <span>{ctaText}</span>
            </span>
          </Link>
        )}
      </div>

      <PremiumVocabPaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        topicTitle={topic.title}
      />
    </article>
  );
};
