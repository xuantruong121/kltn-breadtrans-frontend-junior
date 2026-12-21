"use client";

import React from "react";
import { Volume2 } from "lucide-react";
import type { SpeakerId, StoryView } from "@/lib/api/services/story.service";
import { documentGroups, isTappable, speakerName } from "../mysteryLogic";
import { hasObjectArt, ObjectArt } from "../art/ObjectArt";
import { Portrait } from "../art/Portrait";

type Question = NonNullable<StoryView["question"]>;
type Step = NonNullable<StoryView["step"]>;

/** One line of talk: the speaker's face, their name, the words, and a button to hear it again. */
export function SpeechLine({
  speaker,
  text,
  textVi,
  hidden,
  playing,
  onHear,
}: {
  speaker: SpeakerId;
  text: string;
  textVi?: string;
  /** A listening step hides the words; the learner has to catch them. */
  hidden?: boolean;
  playing: boolean;
  onHear: () => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <Portrait speaker={speaker} className="h-16 w-14 shrink-0 rounded-lg bg-slate-800 sm:h-20 sm:w-[4.5rem]" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-amber-300">{speakerName(speaker)}</p>
        {hidden ? (
          <p className="mt-1 text-slate-300">Nghe kỹ lời nhắn, rồi trả lời.</p>
        ) : (
          <>
            <p className="mt-1 text-lg leading-snug text-white">{text}</p>
            {textVi && <p className="mt-1 text-sm text-slate-300">{textVi}</p>}
          </>
        )}
        <button
          type="button"
          onClick={onHear}
          aria-label={playing ? "Đang đọc" : "Nghe lại"}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-600 px-3 text-sm font-semibold text-slate-100 transition-colors hover:border-amber-400 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Volume2 className={`h-4 w-4 ${playing ? "text-amber-300" : ""}`} strokeWidth={2} aria-hidden />
          {playing ? "Đang đọc…" : "Nghe"}
        </button>
      </div>
    </div>
  );
}

/** Choices as lines of text: what to ask, what was heard. */
export function ChoiceList({ question, disabled, onPick }: { question: Question; disabled: boolean; onPick: (optionId: string) => void }) {
  return (
    <ul className="space-y-2">
      {question.options.map((o, i) => (
        <li key={o.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(o.id)}
            className="flex min-h-12 w-full items-start gap-3 rounded-lg border border-slate-600 bg-slate-800/60 px-4 py-3 text-left text-base text-white transition-colors hover:border-amber-400 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="mt-0.5 w-5 shrink-0 font-mono text-sm font-bold text-amber-300">{String.fromCharCode(65 + i)}</span>
            <span>{o.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The search scene: pictures of what is on the table, with no names. Tap the one the clue describes. */
export function ObjectHunt({ step, question, disabled, onPick }: { step: Step; question: Question; disabled: boolean; onPick: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {step.items.map((item) => {
        const live = isTappable(question, item.id);
        return (
          <li key={item.id}>
            <button
              type="button"
              disabled={disabled || !live}
              onClick={() => onPick(item.id)}
              aria-label={live ? "Đồ vật" : "Đồ vật đã loại"}
              className={`flex aspect-square w-full items-center justify-center rounded-lg border p-3 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                live ? "border-slate-500 bg-slate-800/70 hover:border-amber-400 hover:bg-slate-800" : "border-slate-700 bg-slate-900/60 opacity-35"
              }`}
            >
              {hasObjectArt(item.id) ? <ObjectArt id={item.id} className="h-full w-full" /> : <span className="text-sm text-slate-200">{item.label}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The reading step: the letter and the receipt as paper, every line a button when the question offers it. */
export function ClueReading({ step, question, disabled, onPick }: { step: Step; question: Question; disabled: boolean; onPick: (id: string) => void }) {
  const papers = documentGroups(step.items);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {papers.map((p) => (
        <section key={p.key} aria-label={p.title} className="rounded-md bg-[#f1e5c8] p-4 text-slate-900 shadow-sm">
          <h3 className="mb-2 border-b border-amber-900/30 pb-1 text-xs font-bold uppercase tracking-wide text-amber-900">{p.title}</h3>
          <ul className="space-y-1">
            {p.items.map((item) => {
              const live = isTappable(question, item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={disabled || !live}
                    onClick={() => onPick(item.id)}
                    className={`min-h-11 w-full rounded px-2 py-1.5 text-left font-serif text-base leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-amber-700 ${
                      live ? "hover:bg-amber-300/60" : "cursor-default opacity-50"
                    }`}
                  >
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
