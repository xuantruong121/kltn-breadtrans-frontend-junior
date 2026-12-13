"use client";

import React from "react";
import { motion } from "framer-motion";
import { Volume2, RotateCw, Check, Bookmark, BookmarkCheck } from "lucide-react";
import { VocabWord } from "@/lib/api/services/vocab.service";
import { ReportIssueButton } from "@/components/issue-report";
import { formatIpa } from "../utils/phonetic";

interface FlashcardStageProps {
  word: VocabWord;
  isFlipped: boolean;
  onFlip: () => void;
  onPlayAudio: (accent?: "us" | "uk", text?: string) => void;
  /** "Đã nhớ" (owner 2026-11-26, named 2026-11-27): a word the learner says they know still meets the quiz and the typing. */
  onQuickCheck: () => void;
  onEscalate: () => void;
  /** "Từ đã lưu" (owner 2026-11-16); the button is hidden without a handler (admin preview). */
  isSaved?: boolean;
  saveBusy?: boolean;
  onToggleSave?: () => void;
}

export const FlashcardStage: React.FC<FlashcardStageProps> = ({
  word,
  isFlipped,
  onFlip,
  onPlayAudio,
  onQuickCheck,
  onEscalate,
  isSaved = false,
  saveBusy = false,
  onToggleSave,
}) => {
  // A missing phonetic shows the accent's name, never an IPA-like placeholder.
  const ipaUsText = formatIpa(word.ipaUs);
  const ipaUkText = formatIpa(word.ipaUk);

  return (
    <div className="flex flex-col items-center w-full max-w-2xl sm:max-w-3xl md:max-w-4xl mx-auto space-y-6 short:space-y-3 phone-land:space-y-3">
      {/* 3D Flippable Card Container */}
      <div
        className="w-full h-[490px] sm:h-[530px] md:h-[560px] lg:h-[clamp(300px,calc(100dvh-290px),560px)] short:h-[clamp(300px,calc(100dvh-290px),560px)] phone-land:h-[clamp(230px,calc(100dvh-130px),360px)] [perspective:1000px] cursor-pointer select-none"
        onClick={onFlip}
      >
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
          className="relative w-full h-full [transform-style:preserve-3d]"
        >
          {/* ==================================================== */}
          {/* FRONT FACE */}
          {/* ==================================================== */}
          <div className="glass-face absolute inset-0 w-full h-full [backface-visibility:hidden] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 md:p-9 short:p-6 phone-land:p-4 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
            {/* Top Toolbar */}
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/60 px-3.5 py-1.5 rounded-full">
                Flashcard
              </span>

              <div
                className="flex items-center gap-2 text-slate-600 dark:text-slate-400"
                onClick={(e) => e.stopPropagation()}
              >
                {onToggleSave && (
                  <button
                    type="button"
                    onClick={onToggleSave}
                    disabled={saveBusy}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? `Bỏ lưu ${word.word}` : `Lưu ${word.word} vào Từ đã lưu`}
                    title={isSaved ? "Bỏ lưu từ" : "Lưu vào Từ đã lưu"}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:cursor-wait ${
                      isSaved
                        ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {isSaved ? <BookmarkCheck size={15} aria-hidden="true" /> : <Bookmark size={15} aria-hidden="true" />}
                    {isSaved ? "Đã lưu" : "Lưu từ"}
                  </button>
                )}
                <ReportIssueButton
                  area="VOCABULARY"
                  compact
                  context={{ sourceType: "VOCAB_WORD", sourceId: word.id }}
                />
              </div>
            </div>

            {/* Main Word Body */}
            <div className="flex flex-col items-center justify-center text-center my-auto space-y-4 short:space-y-3 phone-land:space-y-2">
              <h2 className="text-5xl sm:text-6xl md:text-7xl short:text-6xl phone-land:text-4xl font-black text-slate-800 dark:text-slate-100 tracking-tight">
                {word.word}
              </h2>

              {word.pos && (
                <span className="text-sm sm:text-base font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 rounded-full px-4 py-1">
                  ({word.pos})
                </span>
              )}

              {/* Dual Audio Buttons with Phonetics */}
              {/* Wraps onto two rows on a narrow card (mobile check 2026-11-26: at 320 px the
                  two buttons squeezed each other and the phonetic broke after its first slash). */}
              <div
                className="flex flex-wrap items-center justify-center gap-3.5 pt-2 phone-land:pt-0"
                onClick={(e) => e.stopPropagation()}
              >
                {/* US Audio Button (Blue) */}
                <button
                  type="button"
                  onClick={() => onPlayAudio("us")}
                  className="min-h-12 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 text-sm sm:text-base font-bold hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-all active:scale-95 cursor-pointer"
                  title="Nghe phát âm Mỹ"
                  aria-label="Nghe phát âm Mỹ"
                >
                  <Volume2 size={18} className="text-blue-600 dark:text-blue-400" />
                  <span className={ipaUsText ? undefined : "font-semibold"}>{ipaUsText ?? "Giọng Mỹ"}</span>
                </button>

                {/* UK Audio Button (Red) */}
                <button
                  type="button"
                  onClick={() => onPlayAudio("uk")}
                  className="min-h-12 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-sm sm:text-base font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-all active:scale-95 cursor-pointer"
                  title="Nghe phát âm Anh"
                  aria-label="Nghe phát âm Anh"
                >
                  <Volume2 size={18} className="text-rose-600 dark:text-rose-400" />
                  <span className={ipaUkText ? undefined : "font-semibold"}>{ipaUkText ?? "Giọng Anh"}</span>
                </button>
              </div>
            </div>

            {/* Bottom Hint */}
            <div className="flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-400 font-semibold pt-3 phone-land:pt-2 border-t border-slate-100 dark:border-slate-800">
              <RotateCw size={15} className="text-slate-500 dark:text-slate-400" />
              <span>Nhấn để xem nghĩa (hoặc Space)</span>
            </div>
          </div>

          {/* ==================================================== */}
          {/* BACK FACE (Zero-scroll, single-glance layout) */}
          {/* ==================================================== */}
          <div className="glass-face absolute inset-0 w-full h-full [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-3xl border border-sky-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 md:p-9 short:p-5 phone-land:p-4 flex flex-col justify-between gap-2 shadow-sm hover:shadow-md transition-shadow overflow-hidden short:overflow-y-auto phone-land:overflow-y-auto select-none">
            {/* Top Header Bar */}
            <div className="flex items-center justify-between shrink-0">
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-1.5 rounded-full">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Nghĩa & Ngữ cảnh
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayAudio("us");
                }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors text-xs sm:text-sm font-bold cursor-pointer"
                title="Nghe phát âm từ vựng"
                aria-label="Nghe phát âm từ vựng"
              >
                <Volume2 size={16} className="text-blue-600 dark:text-blue-400" />
                <span>{word.word}</span>
              </button>
            </div>

            {/* Primary Meaning Block */}
            <div className="text-center my-auto py-2">
              <h3 className="text-4xl sm:text-5xl md:text-6xl short:text-4xl font-black text-slate-900 dark:text-slate-100 tracking-tight leading-tight">
                {word.meaning}
              </h3>
              <div className="flex items-center justify-center gap-2 mt-2">
                <span className="text-base sm:text-lg md:text-xl font-bold text-slate-600 dark:text-slate-300">
                  {word.word}
                </span>
                {word.pos && (
                  <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800 px-2 py-0.5 text-xs sm:text-sm font-black uppercase text-slate-600 dark:text-slate-300">
                    {word.pos}
                  </span>
                )}
              </div>
            </div>

            {/* Example Sentence Card */}
            {(word.exampleEn || word.exampleVi) && (
              <div
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 p-4 sm:p-5 short:p-3.5 space-y-1.5 text-left shrink-0 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base sm:text-lg md:text-xl short:text-lg font-bold text-slate-800 dark:text-slate-200 leading-snug italic">
                    &ldquo;{word.exampleEn}&rdquo;
                  </p>
                  {word.exampleEn && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onPlayAudio("us", word.exampleEn);
                      }}
                      className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
                      title="Nghe câu ví dụ"
                      aria-label="Nghe câu ví dụ"
                    >
                      <Volume2 size={18} />
                    </button>
                  )}
                </div>
                {word.exampleVi && (
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                    {word.exampleVi}
                  </p>
                )}
              </div>
            )}

            {/* Collocations (Cụm từ thường gặp) */}
            {word.collocations && word.collocations.length > 0 && (
              <div
                className="pt-2 text-left shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-900/90 dark:text-amber-300">
                    Cụm từ thường gặp
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {word.collocations.slice(0, 3).map((collocation) => (
                    <button
                      key={collocation.phrase}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onPlayAudio("us", collocation.phrase);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-amber-200/90 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/40 hover:bg-amber-100/90 dark:hover:bg-amber-900/50 px-3.5 py-1.5 text-sm sm:text-base font-bold text-amber-900 dark:text-amber-200 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 cursor-pointer"
                      title={`Nghe cụm từ: ${collocation.phrase}`}
                      aria-label={`Nghe cụm từ ${collocation.phrase}`}
                    >
                      <span>{collocation.phrase}</span>
                      <span className="text-amber-700 dark:text-amber-400 border-l border-amber-300/80 dark:border-amber-800/60 pl-2 font-medium text-xs sm:text-sm">
                        {collocation.meaningVi}
                      </span>
                      <Volume2
                        size={15}
                        className="text-amber-600/80 dark:text-amber-400 shrink-0"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Card Footer: Flip back hint */}
            <div className="flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-400 font-semibold pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
              <RotateCw size={15} className="text-slate-500 dark:text-slate-400" />
              <span>Nhấn để quay lại từ vựng (Space)</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Action Buttons Below Card */}
      <div className="w-full flex flex-col items-center gap-2.5">
        <div className="flex items-center gap-3.5 w-full">
          {/* Left: [Đã nhớ] (was "Đã thuộc", then "Kiểm tra nhanh" until 2026-11-27) */}
          <button
            type="button"
            onClick={onQuickCheck}
            className="glass-fill flex-1 inline-flex min-h-[52px] sm:min-h-[56px] short:min-h-12 items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-500 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 font-black text-base sm:text-lg transition-all active:scale-98 shadow-2xs focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none cursor-pointer"
          >
            <Check size={20} />
            <span>Đã nhớ</span>
            <kbd className="hidden sm:inline text-xs font-mono font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-md ml-1.5">
              Tab
            </kbd>
          </button>

          {/* Right: [Chưa nhớ] */}
          <button
            type="button"
            onClick={onEscalate}
            className="flex-1 inline-flex min-h-[52px] sm:min-h-[56px] short:min-h-12 items-center justify-center gap-2.5 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white font-black text-base sm:text-lg transition-all active:scale-98 shadow-sm focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none cursor-pointer"
          >
            <span>Chưa nhớ</span>
            <kbd className="hidden sm:inline text-xs font-mono font-bold bg-sky-700 text-white px-2 py-0.5 rounded-md ml-1.5">
              Enter
            </kbd>
          </button>
        </div>

        {/* Subtext Hint */}
        <p className="text-sm short:text-xs text-slate-600 dark:text-slate-400 text-center font-medium">
          Đã nhớ từ này? Trả lời trắc nghiệm và gõ từ để xác nhận. Chưa nhớ thì học đủ các bước.
        </p>
      </div>
    </div>
  );
};
