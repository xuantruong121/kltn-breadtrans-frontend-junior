"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import type { StoryView, SuspectId } from "@/lib/api/services/story.service";
import { PICK_LIMIT, rapportLabel, togglePick } from "../mysteryLogic";
import { Portrait } from "../art/Portrait";

/**
 * The board after the last scene: every clue found and the three suspects.
 * The learner names one person and the two clues that prove it. The server
 * says whether the pair holds; a wrong guess costs stars, so the message says
 * what was wrong, not which answer is right.
 */
export function EvidenceBoard({
  view,
  busy,
  message,
  onAccuse,
}: {
  view: StoryView;
  busy: boolean;
  message: { tone: "bad" | "ok"; text: string } | null;
  onAccuse: (suspectId: SuspectId, clueIds: string[]) => void;
}) {
  const [suspect, setSuspect] = useState<SuspectId | null>(null);
  const [clues, setClues] = useState<string[]>([]);
  const ready = suspect !== null && clues.length === PICK_LIMIT;

  return (
    <section aria-label="Bảng manh mối" className="space-y-6 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 sm:p-6">
      <header>
        <h2 className="text-xl font-bold text-white">Kết luận vụ án</h2>
        <p className="mt-1 text-slate-300">Chọn một người, rồi chọn đúng {PICK_LIMIT} manh mối chứng minh người đó là thủ phạm.</p>
      </header>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-amber-300">Nghi phạm</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {view.suspects.map((s) => {
            const on = suspect === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setSuspect(s.id)}
                className={`flex min-h-16 items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  on ? "border-amber-400 bg-amber-500/15" : "border-slate-600 hover:border-slate-400"
                }`}
              >
                <Portrait speaker={s.id} className="h-14 w-12 shrink-0 rounded bg-slate-800" />
                <span className="min-w-0">
                  <span className="block font-bold text-white">{s.name}</span>
                  <span className="block text-sm text-slate-300">{s.roleVi}</span>
                  <span className="block text-xs text-slate-300">{rapportLabel(view.rapport[s.id])}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-amber-300">
          Manh mối đã tìm được ({clues.length}/{PICK_LIMIT})
        </legend>
        <ul className="space-y-2">
          {view.clues.map((c) => {
            const on = clues.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setClues((p) => togglePick(p, c.id))}
                  className={`w-full rounded-lg border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    on ? "border-amber-400 bg-amber-500/15" : "border-slate-600 hover:border-slate-400"
                  }`}
                >
                  <span className="block text-white">{c.text}</span>
                  <span className="block text-sm text-slate-300">{c.textVi}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {message && (
        <p role="status" className={`font-semibold ${message.tone === "ok" ? "text-emerald-400" : "text-rose-400"}`}>
          {message.text}
        </p>
      )}

      <button
        type="button"
        disabled={!ready || busy}
        onClick={() => suspect && onAccuse(suspect, clues)}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Buộc tội
      </button>
    </section>
  );
}
