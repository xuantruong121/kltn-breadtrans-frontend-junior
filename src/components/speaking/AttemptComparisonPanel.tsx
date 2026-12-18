"use client";

import { compareSpeakingAttempts, wordProblemLabel, type ComparedWord } from "@/lib/speaking/attemptComparison";
import { formatSpeakingScore, scoreDelta } from "@/lib/speaking/speakingExperienceLogic";
import type { PronunciationAssessmentData } from "@/lib/api/services/speaking.service";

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
      <h3 className={`text-sm font-bold ${tone}`}>
        {title} ({words.length})
      </h3>
      <ul className="mt-1 space-y-0.5">
        {words.map((w, i) => (
          <li key={`${w.word}-${i}`} className="text-sm text-slate-700 dark:text-slate-200">
            <button
              type="button"
              onClick={() => onSelectWord?.(w.word)}
              className="cursor-pointer font-bold underline-offset-2 hover:underline focus-visible:underline"
            >
              {w.word}
            </button>
            : {describe(w)}
          </li>
        ))}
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
  onSelectWord,
}: AttemptComparisonPanelProps) {
  const delta = scoreDelta(currentScore, previousScore) ?? 0;
  const comparison = compareSpeakingAttempts(current, previous, { scripted, targetText });
  const free = comparison?.free;
  const words = comparison?.words;
  const unchanged =
    words && !words.fixed.length && !words.still.length && !words.fresh.length;

  return (
    <section
      aria-labelledby="attempt-compare"
      className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 id="attempt-compare" className="text-base font-bold text-slate-900 dark:text-slate-100">
        So với lần trước
      </h2>
      <p className="text-sm text-slate-700 dark:text-slate-200">
        Điểm tổng {formatSpeakingScore(previousScore)} → <strong>{formatSpeakingScore(currentScore)}</strong>{" "}
        <span className={delta >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>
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
            Ngữ pháp: {GRAMMAR[free.grammar.before] ?? free.grammar.before} → {GRAMMAR[free.grammar.after] ?? free.grammar.after}
          </>
        )}
      </p>

      {words && (
        <>
          <WordList
            title="Đã sửa được"
            tone="text-emerald-700 dark:text-emerald-400"
            words={words.fixed}
            describe={(w) => `${wordProblemLabel(w.beforeOmitted, w.before)} → ${score(w.after)}`}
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
          {unchanged && (
            <p className="text-sm text-slate-600 dark:text-slate-400">Cả hai lần không có từ nào dưới 80%.</p>
          )}
        </>
      )}

      {comparison && comparison.sentences.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Theo từng câu</h3>
          <ul className="mt-1 space-y-1">
            {comparison.sentences.map((s, i) => (
              <li key={i} className="text-sm text-slate-700 dark:text-slate-200">
                Câu {i + 1} ({s.text}): {s.after === 0 ? "không còn từ sai" : `${s.after} từ sai`}, lần trước {s.before}
              </li>
            ))}
          </ul>
        </div>
      )}

      {free && free.fixedErrors.length + free.remainingErrors.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Lỗi câu của lần trước</h3>
          <ul className="mt-1 space-y-1">
            {free.fixedErrors.map((e) => (
              <li key={e.original} className="text-sm text-emerald-700 dark:text-emerald-400">
                Đã sửa: “{e.original}” thành “{e.corrected}”
              </li>
            ))}
            {free.remainingErrors.map((e) => (
              <li key={e.original} className="text-sm text-rose-700 dark:text-rose-400">
                Vẫn còn: “{e.original}”, nên nói “{e.corrected}”
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
