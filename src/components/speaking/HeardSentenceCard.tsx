"use client";

import { BookOpen, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";

import type { WordAssessmentItem } from "@/lib/api/services/speaking.service";
import {
  accuracyTier,
  alignHeardWords,
  diffAgainstCorrected,
  heardWordNote,
  type AccuracyTier,
  type HeardToken,
} from "@/lib/speaking/heardSentence";
import { getWordDiagnosticDetails } from "@/lib/speaking/speakingPracticeLogic";

interface HeardSentenceCardProps {
  transcript?: string | null;
  /** Azure accuracy per heard word; absent for answers graded before 2026-12-07. */
  words?: WordAssessmentItem[] | null;
  /** The grader's correct version of the answer; absent when nothing needs fixing. */
  correctedSentence?: string | null;
  /** IPA by lower-case word, shown under the words once the result is on screen. */
  ipa?: Record<string, string>;
  onPlaySample?: (word: string) => void;
  onSelectWord?: (word: string) => void;
}

type Selected = { side: "heard" | "corrected"; index: number } | null;

const TIER_STYLE: Record<AccuracyTier, string> = {
  good: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  fair: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  poor: "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
  none: "border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
};
const DIFFERS_STYLE =
  "underline decoration-rose-500 decoration-wavy decoration-2 underline-offset-4";

/**
 * "Hệ thống nghe được" of a free answer: the heard words coloured by Azure
 * accuracy, the corrected sentence, and each word that differs with a note.
 * IPA sits under every word it is known for. Read-aloud exercises never show
 * this card; their target text carries the colours and the IPA.
 */
export function HeardSentenceCard({
  transcript,
  words,
  correctedSentence,
  ipa,
  onPlaySample,
  onSelectWord,
}: HeardSentenceCardProps) {
  const [selected, setSelected] = useState<Selected>(null);

  const heard = useMemo(
    () => alignHeardWords(transcript, words),
    [transcript, words],
  );
  const diff = useMemo(
    () => diffAgainstCorrected(heard, correctedSentence),
    [heard, correctedSentence],
  );

  if (!heard.length) return null;

  const hasScores = heard.some((token) => token.accuracy !== null);
  const ipaOf = (token: HeardToken) =>
    token.lookup ? ipa?.[token.lookup] : undefined;

  const renderToken = (
    token: HeardToken,
    index: number,
    side: "heard" | "corrected",
    differs: boolean,
  ) => {
    const isSelected = selected?.side === side && selected.index === index;
    const tier = side === "heard" ? accuracyTier(token.accuracy) : "none";
    const phonetic = ipaOf(token);
    return (
      <button
        key={`${side}-${token.display}-${index}`}
        type="button"
        onClick={() => setSelected(isSelected ? null : { side, index })}
        aria-pressed={isSelected}
        title={
          token.accuracy !== null
            ? `"${token.norm}": ${Math.round(token.accuracy)}% - nhấn để xem chi tiết`
            : `"${token.norm}": nhấn để xem chi tiết`
        }
        className={`flex min-w-9 cursor-pointer flex-col items-center rounded-xl border px-2.5 py-1 text-center transition-colors hover:border-amber-400 ${TIER_STYLE[tier]} ${isSelected ? "ring-2 ring-amber-500" : ""}`}
      >
        <span
          className={`text-base font-black leading-snug ${differs ? DIFFERS_STYLE : ""}`}
        >
          {token.display}
        </span>
        {phonetic && (
          <span className="text-xs font-medium leading-tight text-slate-600 dark:text-slate-400">
            {phonetic}
          </span>
        )}
      </button>
    );
  };

  const inspector = (() => {
    if (!selected) return null;
    const token =
      selected.side === "heard"
        ? heard[selected.index]
        : diff.correctedTokens[selected.index];
    if (!token) return null;
    const change = diff.changes.find((c) =>
      selected.side === "heard"
        ? c.heard === token.norm
        : c.corrected === token.norm,
    );
    // What to pronounce: the right word when this one was heard wrongly.
    const modelWord =
      selected.side === "heard"
        ? (change?.corrected ?? token.lookup)
        : token.lookup;
    const scored =
      selected.side === "heard" && token.accuracy !== null
        ? getWordDiagnosticDetails({
            word: token.norm,
            accuracyScore: token.accuracy,
            errorType: "None",
          })
        : null;
    return (
      <div className="mt-3 space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 dark:border-amber-900/60 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-lg font-black text-slate-900 dark:text-slate-100">
              {token.norm}
            </span>
            {ipaOf(token) && (
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {ipaOf(token)}
              </span>
            )}
            {scored ? (
              <span
                className={`rounded-lg border px-2.5 py-0.5 text-xs font-black ${scored.statusClass}`}
              >
                {scored.statusBadge}
              </span>
            ) : selected.side === "corrected" ? (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Từ trong câu đúng
              </span>
            ) : (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-black text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Chưa có điểm từng từ
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onPlaySample && modelWord && (
              <button
                type="button"
                onClick={() => onPlaySample(modelWord)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
                title={`Nghe phát âm chuẩn: ${modelWord}`}
              >
                <Volume2 size={14} aria-hidden="true" />
                <span>Nghe phát âm chuẩn</span>
              </button>
            )}
            {onSelectWord && token.lookup && (
              <button
                type="button"
                onClick={() => onSelectWord(token.lookup as string)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                title="Mở từ điển tra nghĩa"
              >
                <BookOpen size={14} aria-hidden="true" />
                <span>Tra từ</span>
              </button>
            )}
          </div>
        </div>
        {scored && (
          <p className="text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-200">
            {scored.explanation}
          </p>
        )}
        {change && (
          <p className="text-sm font-semibold leading-relaxed text-rose-800 dark:text-rose-300">
            {heardWordNote(change)}
          </p>
        )}
      </div>
    );
  })();

  const phoneticOf = (word: string | null) => {
    if (!word) return undefined;
    return /^[a-z][a-z'-]{0,29}$/.test(word) ? ipa?.[word] : undefined;
  };

  return (
    <section
      aria-label="Hệ thống nghe được"
      className="my-2 w-full shrink-0 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
        Hệ thống nghe được
      </h3>
      <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-400">
        Bấm vào từ để nghe phát âm chuẩn hoặc tra từ.
        {hasScores && " Màu cho biết mức chính xác của từng từ."}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {heard.map((token, index) =>
          renderToken(token, index, "heard", diff.heardDiffers[index]),
        )}
      </div>

      {hasScores && (
        <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-500" />
            Đạt chuẩn (&ge; 80%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-500" />
            Cần chỉnh lại (60-79%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-rose-500" />
            Chưa đạt (&lt; 60%)
          </span>
        </p>
      )}

      {diff.correctedTokens.length > 0 && diff.changes.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-sm font-black text-slate-900 dark:text-slate-100">
            Câu đúng
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {diff.correctedTokens.map((token, index) =>
              renderToken(token, index, "corrected", diff.correctedDiffers[index]),
            )}
          </div>

          <ul className="mt-3 space-y-2">
            {diff.changes.map((change, index) => (
              <li
                key={`${change.heard}-${change.corrected}-${index}`}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 dark:border-rose-900/60 dark:bg-rose-950/30"
              >
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-black text-rose-900 dark:text-rose-200">
                  {change.heard ? (
                    <span>
                      {change.heard}
                      {phoneticOf(change.heard) && (
                        <span className="ml-1.5 font-medium text-rose-800/80 dark:text-rose-300/80">
                          {phoneticOf(change.heard)}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="font-medium">(không nghe thấy)</span>
                  )}
                  <span aria-hidden="true">&rarr;</span>
                  {change.corrected ? (
                    <span>
                      {change.corrected}
                      {phoneticOf(change.corrected) && (
                        <span className="ml-1.5 font-medium text-rose-800/80 dark:text-rose-300/80">
                          {phoneticOf(change.corrected)}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="font-medium">(bỏ từ này)</span>
                  )}
                </p>
                <p className="mt-0.5 text-sm font-medium leading-relaxed text-rose-900/90 dark:text-rose-200/90">
                  {heardWordNote(change)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {inspector}
    </section>
  );
}
