"use client";

import { Fragment } from "react";
import { ChevronDown } from "lucide-react";
import {
  compareSpeakingAttempts,
  groupWordsByNote,
  wordProblemLabel,
  type ComparedWord,
} from "@/lib/speaking/attemptComparison";
import {
  formatSpeakingScore,
  scoreDelta,
} from "@/lib/speaking/speakingExperienceLogic";
import type { PronunciationAssessmentData } from "@/lib/api/services/speaking.service";
import {
  recordingChangeNote,
  type RecordingNote,
} from "@/lib/speaking/recordingQuality";

const GRAMMAR: Record<string, string> = {
  OK: "đúng",
  MINOR_ERRORS: "còn lỗi nhỏ",
  CLEAR_ERRORS: "câu chính sai",
};

interface AttemptComparisonPanelProps {
  currentScore: number;
  previousScore?: number | null;
  current?: PronunciationAssessmentData | null;
  /** Absent while last time's result is loading or when it cannot be read. */
  previous?: PronunciationAssessmentData | null;
  scripted: boolean;
  targetText: string;
  /** Notes about this recording and last time's (noisy room, quiet voice). */
  currentNotes?: RecordingNote[];
  previousNotes?: RecordingNote[];
  onSelectWord?: (word: string) => void;
}

const score = (value: number | null) => `${Math.round(value ?? 0)}%`;

function WordList({
  title,
  tone,
  words,
  describe,
  onSelectWord,
}: {
  title: string;
  tone: string;
  words: ComparedWord[];
  describe: (w: ComparedWord) => string;
  onSelectWord?: (word: string) => void;
}) {
  if (words.length === 0) return null;
  return (
    <div>
      <h3 className={`text-base font-bold ${tone}`}>
        {title} ({words.length})
      </h3>
      <ul className="mt-1 space-y-0.5">
        {groupWordsByNote(words, describe).map((group) => {
          const buttons = group.words.map((name, i) => (
            <Fragment key={`${name}-${i}`}>
              {i > 0 && ", "}
              <button
                type="button"
                onClick={() => onSelectWord?.(name)}
                className="cursor-pointer font-bold underline-offset-2 hover:underline focus-visible:underline"
              >
                {name}
              </button>
            </Fragment>
          ));
          return (
            <li
              key={group.note}
              className="text-base text-slate-700 dark:text-slate-200"
            >
              {group.words.length === 1 ? (
                <>
                  {buttons}: {group.note}
                </>
              ) : (
                <>
                  {group.note} ({group.words.length}): {buttons}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AttemptComparisonPanel({
  currentScore,
  previousScore,
  current,
  previous,
  scripted,
  targetText,
  currentNotes = [],
  previousNotes = [],
  onSelectWord,
}: AttemptComparisonPanelProps) {
  const delta = scoreDelta(currentScore, previousScore) ?? 0;
  const comparison = compareSpeakingAttempts(current, previous, {
    scripted,
    targetText,
  });
  const free = comparison?.free;
  const words = comparison?.words;
  const unchanged =
    words &&
    !words.fixed.length &&
    !words.still.length &&
    !words.fresh.length &&
    !words.slipped.length;
  const changeNote = recordingChangeNote(currentNotes, previousNotes);
  const mainDrop = comparison?.mainDrop;
  const counts = words
    ? [
        {
          label: "Đã sửa",
          count: words.fixed.length,
          tone: "text-emerald-700 dark:text-emerald-400",
        },
        {
          label: "Vẫn còn sai",
          count: words.still.length,
          tone: "text-amber-700 dark:text-amber-400",
        },
        {
          label: "Mới sai",
          count: words.fresh.length,
          tone: "text-rose-700 dark:text-rose-400",
        },
      ].filter((c) => c.count > 0)
    : [];

  return (
    <section
      aria-labelledby="attempt-compare"
      className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2
        id="attempt-compare"
        className="text-lg font-bold text-slate-900 dark:text-slate-100"
      >
        So với lần trước
      </h2>
      <p className="text-base text-slate-800 dark:text-slate-100">
        Điểm tổng {formatSpeakingScore(previousScore)} →{" "}
        <strong>{formatSpeakingScore(currentScore)}</strong>{" "}
        <span
          className={
            delta >= 0
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-rose-700 dark:text-rose-400"
          }
        >
          ({delta > 0 ? "+" : ""}
          {formatSpeakingScore(delta)})
        </span>
        {free?.pronunciation && (
          <>
            <br />
            Phát âm {free.pronunciation.before} → {free.pronunciation.after}
          </>
        )}
        {free?.content && (
          <>
            <br />
            Nội dung {free.content.before}/10 → {free.content.after}/10
          </>
        )}
        {free?.grammar && (
          <>
            <br />
            Ngữ pháp: {GRAMMAR[free.grammar.before] ??
              free.grammar.before} →{" "}
            {GRAMMAR[free.grammar.after] ?? free.grammar.after}
          </>
        )}
      </p>

      {delta < 0 && mainDrop && (
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Điểm giảm chủ yếu do {mainDrop.label.toLowerCase()} ({mainDrop.before}{" "}
          → {mainDrop.after}).
          {mainDrop.label === "Trôi chảy" &&
            " Phần này Azure chấm theo quãng ngắt nghỉ và nhịp đọc, không nằm ở một từ cụ thể."}
        </p>
      )}

      {delta < 0 && changeNote && (
        <p className="text-base font-semibold text-amber-800 dark:text-amber-300">
          {changeNote}
        </p>
      )}

      {counts.length > 0 && (
        <p className="text-base text-slate-700 dark:text-slate-200">
          {counts.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 && " · "}
              <span className={`font-semibold ${c.tone}`}>
                {c.label} {c.count}
              </span>
            </Fragment>
          ))}
        </p>
      )}

      {comparison && (
        <details className="group border-t border-slate-200 pt-3 dark:border-slate-800">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-base font-semibold text-slate-800 hover:text-slate-950 dark:text-slate-100 [&::-webkit-details-marker]:hidden">
            <ChevronDown
              className="size-4 transition-transform group-open:rotate-180"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span className="group-open:hidden">Xem chi tiết</span>
            <span className="hidden group-open:inline">Ẩn chi tiết</span>
          </summary>
          <div className="mt-3 space-y-4">
            {comparison && comparison.scores.length > 0 && (
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Điểm từng phần
                </h3>
                <ul className="mt-1 space-y-0.5">
                  {comparison.scores.map((s) => (
                    <li
                      key={s.label}
                      className={`text-base ${
                        s.after < s.before
                          ? "font-semibold text-rose-700 dark:text-rose-400"
                          : "text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {s.label} {s.before} → {s.after}
                    </li>
                  ))}
                </ul>
                {delta < 0 && !mainDrop && (
                  <p className="mt-2 text-base text-slate-700 dark:text-slate-200">
                    Các phần điểm đều giảm rất ít (dưới 3 điểm mỗi phần), không
                    có một chỗ nào giảm rõ rệt.
                  </p>
                )}
              </div>
            )}

            {words && (
              <>
                <WordList
                  title="Đã sửa được"
                  tone="text-emerald-700 dark:text-emerald-400"
                  words={words.fixed}
                  describe={(w) =>
                    `${wordProblemLabel(w.beforeOmitted, w.before)} → ${score(w.after)}`
                  }
                  onSelectWord={onSelectWord}
                />
                <WordList
                  title="Vẫn còn sai"
                  tone="text-amber-700 dark:text-amber-400"
                  words={words.still}
                  describe={(w) =>
                    `lần trước ${wordProblemLabel(w.beforeOmitted, w.before)}, lần này ${wordProblemLabel(w.afterOmitted, w.after)}`
                  }
                  onSelectWord={onSelectWord}
                />
                <WordList
                  title="Mới sai lần này"
                  tone="text-rose-700 dark:text-rose-400"
                  words={words.fresh}
                  describe={(w) => wordProblemLabel(w.afterOmitted, w.after)}
                  onSelectWord={onSelectWord}
                />
                <WordList
                  title="Giảm điểm nhưng vẫn trên 80%"
                  tone="text-slate-800 dark:text-slate-100"
                  words={words.slipped}
                  describe={(w) => `${score(w.before)} → ${score(w.after)}`}
                  onSelectWord={onSelectWord}
                />
                {unchanged && (
                  <p className="text-base text-slate-700 dark:text-slate-300">
                    Cả hai lần không có từ nào dưới 80% và không từ nào tụt từ
                    10 điểm trở lên.
                  </p>
                )}
              </>
            )}

            {comparison && comparison.sentences.length > 0 && (
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Theo từng câu
                </h3>
                <ul className="mt-1 space-y-1">
                  {comparison.sentences.map((s, i) => (
                    <li
                      key={i}
                      className="text-base text-slate-700 dark:text-slate-200"
                    >
                      Câu {i + 1} ({s.text}):{" "}
                      {s.after === 0 ? "không còn từ sai" : `${s.after} từ sai`}
                      , lần trước {s.before}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {free &&
              free.fixedErrors.length + free.remainingErrors.length > 0 && (
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Lỗi câu của lần trước
                  </h3>
                  <ul className="mt-1 space-y-1">
                    {free.fixedErrors.map((e) => (
                      <li
                        key={e.original}
                        className="text-base text-emerald-700 dark:text-emerald-400"
                      >
                        Đã sửa: “{e.original}” thành “{e.corrected}”
                      </li>
                    ))}
                    {free.remainingErrors.map((e) => (
                      <li
                        key={e.original}
                        className="text-base text-rose-700 dark:text-rose-400"
                      >
                        Vẫn còn: “{e.original}”, nên nói “{e.corrected}”
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        </details>
      )}
    </section>
  );
}
