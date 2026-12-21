"use client";

import React from "react";
import { Star, Volume2 } from "lucide-react";
import type { StoryAnswerResponse, StoryResult } from "@/lib/api/services/story.service";
import { BreadCoinIcon } from "@/components/ui/BreadCoinIcon";

/** The sentence a learner says out loud to hear a word again; the browser voice reads it. */
function say(word: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = "en-US";
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}

/**
 * The end of a case: the ending the stars earned, what the learner got wrong,
 * the reward (only the first solve pays) and the detective's notebook with the
 * words of the case, each one a button that reads it aloud.
 */
export function CaseResult({
  result,
  reward,
  onBack,
  onAgain,
  busy,
}: {
  result: StoryResult;
  reward: StoryAnswerResponse["reward"];
  onBack: () => void;
  onAgain: () => void;
  busy: boolean;
}) {
  return (
    <section aria-label="Kết quả vụ án" className="space-y-6 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 sm:p-6">
      <header className="flex flex-wrap items-center gap-4">
        <div className="flex gap-1" role="img" aria-label={`${result.stars} trên 3 sao`}>
          {[1, 2, 3].map((n) => (
            <Star key={n} className={`h-9 w-9 ${n <= result.stars ? "fill-amber-400 text-amber-400" : "text-slate-600"}`} strokeWidth={1.75} aria-hidden />
          ))}
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white">Vụ án đã khép lại</h2>
          {reward && reward.granted > 0 && (
            <p className="mt-1 inline-flex items-center gap-2 font-semibold text-amber-300">
              +{reward.granted} <BreadCoinIcon className="h-5 w-5 text-amber-400" /> Bánh Mì
            </p>
          )}
          {reward && !reward.firstClear && <p className="mt-1 text-sm text-slate-300">Phá lại không nhận thêm Bánh Mì, chỉ cải thiện số sao.</p>}
        </div>
      </header>

      <div className="space-y-3 border-l-2 border-amber-400 pl-4">
        <p className="text-lg leading-relaxed text-white">{result.ending.text}</p>
        <p className="text-slate-300">{result.ending.textVi}</p>
        {result.ending.epilogue && (
          <>
            <p className="pt-2 text-white">{result.ending.epilogue.text}</p>
            <p className="text-slate-300">{result.ending.epilogue.textVi}</p>
          </>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-3 text-center">
        {[
          ["Trả lời sai", result.mistakes],
          ["Lần hỏi thú ảo", result.hintsUsed],
          ["Buộc tội sai", result.accuseMisses],
        ].map(([label, n]) => (
          <div key={label as string} className="border-t border-slate-700 pt-2">
            <dd className="text-2xl font-bold text-white">{n}</dd>
            <dt className="text-sm text-slate-300">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="text-sm text-slate-300">3 sao: tối đa 2 lỗi · 2 sao: tối đa 6 lỗi. Mỗi lần hỏi thú ảo tính 1 lỗi, buộc tội sai tính 2 lỗi.</p>

      <div>
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-amber-300">Sổ tay thám tử</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {result.words.map((w) => (
            <li key={w.en}>
              <button
                type="button"
                onClick={() => say(w.en)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-slate-700 px-3 py-2 text-left hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <span>
                  <span className="font-semibold text-white">{w.en}</span>
                  <span className="ml-2 text-sm text-slate-300">{w.vi}</span>
                </span>
                <Volume2 className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          Về Đấu trường
        </button>
        {result.stars < 3 && (
          <button
            type="button"
            onClick={onAgain}
            disabled={busy}
            className="min-h-12 rounded-lg border border-slate-600 px-5 font-semibold text-slate-100 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50"
          >
            Phá lại để lấy thêm sao
          </button>
        )}
      </div>
    </section>
  );
}
