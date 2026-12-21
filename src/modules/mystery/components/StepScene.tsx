"use client";

import React, { useEffect, useState } from "react";
import type { StoryAnswerResponse, StoryView } from "@/lib/api/services/story.service";
import { answerFeedback, speakerName, stageBeat } from "../mysteryLogic";
import { SceneArt } from "../art/SceneArt";
import { ChoiceList, ClueReading, ObjectHunt, SpeechLine } from "./StepParts";
import { PetHint, type HintShown } from "./PetHint";
import type { LineAudio } from "../useLineAudio";

/**
 * One scene of the case: the backdrop, what is said, then the question in the
 * form the scene calls for (ask, listen, search, read). After an answer the
 * reply and any new clue stay on screen until the learner moves on.
 */
export function StepScene({
  view,
  pending,
  busy,
  hintBusy,
  hint,
  autoRead,
  audio,
  onAnswer,
  onContinue,
  onHint,
}: {
  view: StoryView;
  pending: StoryAnswerResponse | null;
  busy: boolean;
  hintBusy: boolean;
  hint: HintShown | null;
  autoRead: boolean;
  audio: LineAudio;
  onAnswer: (optionId: string) => void;
  onContinue: () => void;
  onHint: () => void;
}) {
  const step = view.step!;
  const [seen, setSeen] = useState(0);
  const [subtitles, setSubtitles] = useState(false);
  const beat = stageBeat({ lines: step.lines.length, seen });
  const line = step.lines[Math.min(seen, step.lines.length - 1)];
  const listening = step.kind === "listen";

  // Each new line is read out when the learner has asked for that.
  const { play } = audio;
  useEffect(() => {
    if (autoRead && beat === "line" && line) play(view.caseId, line);
  }, [autoRead, beat, line, play, view.caseId]);
  useEffect(() => {
    if (!autoRead || !pending) return;
    const spoken = pending.bonusLine ?? pending.reply;
    if (spoken) play(view.caseId, spoken);
  }, [autoRead, pending, play, view.caseId]);

  const feedback = pending ? answerFeedback({ correct: pending.correct, stepDone: pending.stepDone, newClueCount: pending.newClues.length }) : null;
  const q = view.question;

  return (
    <section aria-label={step.title} className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100">
      <div className="relative h-40 sm:h-56">
        <SceneArt place={step.place} className="absolute inset-0 h-full w-full" />
        <p className="absolute bottom-3 left-4 rounded bg-black/55 px-2.5 py-1 text-sm font-semibold text-white">
          Cảnh {step.index + 1}/{step.count} · {step.title}
        </p>
      </div>

      <div className="space-y-5 p-4 sm:p-6">
        {pending ? (
          <>
            {pending.reply && (
              <SpeechLine
                speaker={pending.reply.speaker}
                text={pending.reply.text}
                textVi={pending.reply.textVi}
                playing={audio.playing === pending.reply.id}
                onHear={() => audio.play(view.caseId, pending.reply!)}
              />
            )}
            {pending.bonusLine && (
              <SpeechLine
                speaker={pending.bonusLine.speaker}
                text={pending.bonusLine.text}
                textVi={pending.bonusLine.textVi}
                playing={audio.playing === pending.bonusLine.id}
                onHear={() => audio.play(view.caseId, pending.bonusLine!)}
              />
            )}
            <p role="status" className={`font-semibold ${feedback!.tone === "ok" ? "text-emerald-400" : "text-rose-400"}`}>
              {feedback!.text}
            </p>
            {pending.newClues.map((c) => (
              <p key={c.id} className="border-l-2 border-amber-400 pl-3 text-sm text-slate-200">
                <span className="block text-xs font-bold uppercase tracking-wide text-amber-300">Manh mối mới</span>
                {c.text}
                <span className="block text-slate-300">{c.textVi}</span>
              </p>
            ))}
            <button
              type="button"
              onClick={onContinue}
              className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              {pending.correct ? "Tiếp tục" : "Thử lại"}
            </button>
          </>
        ) : beat === "line" && line ? (
          <>
            <SpeechLine
              speaker={line.speaker}
              text={line.text}
              hidden={listening && !subtitles}
              playing={audio.playing === line.id}
              onHear={() => audio.play(view.caseId, line)}
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setSeen((n) => n + 1)}
                className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                {seen + 1 < step.lines.length ? "Tiếp" : "Sang câu hỏi"}
              </button>
              {listening && (
                <button
                  type="button"
                  onClick={() => setSubtitles((v) => !v)}
                  aria-pressed={subtitles}
                  className="min-h-12 rounded-lg border border-slate-600 px-4 text-sm font-semibold text-slate-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  {subtitles ? "Ẩn phụ đề" : "Hiện phụ đề"}
                </button>
              )}
            </div>
          </>
        ) : q ? (
          <>
            {listening && (
              <button
                type="button"
                onClick={() => audio.play(view.caseId, step.lines[0])}
                className="min-h-11 rounded-lg border border-slate-600 px-4 text-sm font-semibold text-slate-200 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {audio.playing === step.lines[0].id ? "Đang đọc…" : `Nghe lại lời của ${speakerName(step.lines[0].speaker)}`}
              </button>
            )}
            <h2 className="text-lg font-bold leading-snug text-white sm:text-xl">{q.prompt}</h2>
            {step.kind === "search" ? (
              <ObjectHunt step={step} question={q} disabled={busy} onPick={onAnswer} />
            ) : step.kind === "read" ? (
              <ClueReading step={step} question={q} disabled={busy} onPick={onAnswer} />
            ) : (
              <ChoiceList question={q} disabled={busy} onPick={onAnswer} />
            )}
            <PetHint hintsLeft={view.hintsLeft} hinted={view.hinted} questionId={q.id} shown={hint} busy={hintBusy} disabled={busy} onAsk={onHint} />
          </>
        ) : null}
      </div>
    </section>
  );
}
