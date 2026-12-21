"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
  storyService,
  type StoryAnswerResponse,
  type StorySnapshot,
  type SuspectId,
} from "@/lib/api/services/story.service";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { arenaSound } from "@/modules/arena/sound/arenaSound";
import { MATCH_END_QUERY_KEYS } from "@/modules/arena/arenaWallet";
import { introSeenKey, rapportLabel } from "../mysteryLogic";
import { useLineAudio } from "../useLineAudio";
import { SceneArt } from "../art/SceneArt";
import { CaseResult } from "./CaseResult";
import { ChoiceList } from "./StepParts";
import { EvidenceBoard } from "./EvidenceBoard";
import type { HintShown } from "./PetHint";
import { StepScene } from "./StepScene";

const AUTO_READ_KEY = "mystery:autoread";

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

/**
 * Plays one case from the snapshot the server holds. Every move goes to the
 * server and the answer comes back as the new scene; the browser keeps only
 * what it is showing right now (a reply waiting to be read, a hint).
 */
export function MysteryGame({
  caseId,
  userId,
  initial,
  onExit,
}: {
  caseId: string;
  userId: number | string;
  initial: StorySnapshot;
  onExit: () => void;
}) {
  const queryClient = useQueryClient();
  const audio = useLineAudio();
  const [snap, setSnap] = useState<StorySnapshot>(initial);
  const [pending, setPending] = useState<StoryAnswerResponse | null>(null);
  const [reward, setReward] = useState<StoryAnswerResponse["reward"]>(null);
  const [busy, setBusy] = useState(false);
  const [hintBusy, setHintBusy] = useState(false);
  const [hint, setHint] = useState<HintShown | null>(null);
  const [board, setBoard] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoRead, setAutoRead] = useState(() => readFlag(AUTO_READ_KEY, true));
  const [intro, setIntro] = useState<number | null>(() => {
    const v = initial.view;
    const fresh = v.phase === "investigate" && v.step?.index === 0 && v.clues.length === 0 && v.mistakes === 0 && v.hintsUsed === 0;
    return fresh && !readFlag(introSeenKey(userId, caseId), false) ? 0 : null;
  });

  const view = snap.view;

  const refresh = useCallback(async () => {
    const fresh = await storyService.current(caseId);
    if (fresh) setSnap(fresh);
    setPending(null);
  }, [caseId]);

  const fail = useCallback(
    async (e: unknown) => {
      if (axios.isAxiosError(e) && e.response?.status === 409) return refresh();
      setError(getApiErrorMessage(e, "Không gửi được. Vui lòng thử lại."));
    },
    [refresh]
  );

  const answer = async (optionId: string) => {
    const q = view.question;
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await storyService.answer(caseId, { questionId: q.id, optionId });
      arenaSound.play(r.correct ? "correct" : "wrong");
      setPending(r);
      if (r.reward) {
        setReward(r.reward);
        arenaSound.play("win");
        for (const key of [...MATCH_END_QUERY_KEYS, ["story-cases"]]) void queryClient.invalidateQueries({ queryKey: [...key] });
      }
    } catch (e) {
      await fail(e);
    } finally {
      setBusy(false);
    }
  };

  const proceed = () => {
    if (!pending) return;
    setSnap(pending);
    setPending(null);
    audio.stop();
  };

  const askHint = async () => {
    const q = view.question;
    if (!q || hintBusy) return;
    setHintBusy(true);
    setError(null);
    try {
      const r = await storyService.hint(caseId, { questionId: q.id });
      setSnap(r);
      setHint({ questionId: q.id, promptVi: r.promptVi, linesVi: r.linesVi });
    } catch (e) {
      await fail(e);
    } finally {
      setHintBusy(false);
    }
  };

  const accuse = async (suspectId: SuspectId, clueIds: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const r = await storyService.accuse(caseId, { suspectId, clueIds });
      arenaSound.play(r.verdict === "ok" ? "correct" : "wrong");
      setSnap(r);
      setBoard({ tone: r.verdict === "ok" ? "ok" : "bad", text: r.message });
    } catch (e) {
      await fail(e);
    } finally {
      setBusy(false);
    }
  };

  const again = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await storyService.restart(caseId);
      setSnap(r);
      setReward(null);
      setHint(null);
      setBoard(null);
      setPending(null);
      setIntro(null);
    } catch (e) {
      await fail(e);
    } finally {
      setBusy(false);
    }
  };

  const toggleAutoRead = () => {
    const next = !autoRead;
    setAutoRead(next);
    if (!next) audio.stop();
    try {
      window.localStorage.setItem(AUTO_READ_KEY, next ? "1" : "0");
    } catch {
      /* storage blocked */
    }
  };

  const endIntro = () => {
    setIntro(null);
    try {
      window.localStorage.setItem(introSeenKey(userId, caseId), "1");
    } catch {
      /* storage blocked */
    }
  };

  useEffect(() => {
    const start = () => arenaSound.unlock();
    window.addEventListener("pointerdown", start, { once: true });
    return () => window.removeEventListener("pointerdown", start);
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24 lg:pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-semibold text-slate-700 hover:text-amber-700 focus-visible:outline-2 focus-visible:outline-amber-500 dark:text-slate-200 dark:hover:text-amber-300"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden />
          Về Đấu trường
        </button>
        <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Thám Tử Bánh Mì · {view.title}</h1>
        <button
          type="button"
          onClick={toggleAutoRead}
          aria-pressed={autoRead}
          className="min-h-11 rounded-md px-2 text-sm font-semibold text-slate-700 hover:text-amber-700 focus-visible:outline-2 focus-visible:outline-amber-500 dark:text-slate-300 dark:hover:text-amber-300"
        >
          Tự đọc lời thoại: {autoRead ? "bật" : "tắt"}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_280px] [&>*]:min-w-0">
        <div>
          {intro !== null ? (
            <Intro panels={snap.introVi} index={intro} onNext={() => (intro + 1 < snap.introVi.length ? setIntro(intro + 1) : endIntro())} onSkip={endIntro} />
          ) : view.phase === "solved" && snap.result ? (
            <CaseResult result={snap.result} reward={reward} onBack={onExit} onAgain={again} busy={busy} />
          ) : view.phase === "accuse" ? (
            <EvidenceBoard view={view} busy={busy} message={board} onAccuse={accuse} />
          ) : view.phase === "closing" ? (
            <Closing view={view} pending={pending} busy={busy} board={board} onAnswer={answer} onContinue={proceed} />
          ) : view.step ? (
            <StepScene
              key={view.step.id}
              view={view}
              pending={pending}
              busy={busy}
              hintBusy={hintBusy}
              hint={hint}
              autoRead={autoRead}
              audio={audio}
              onAnswer={answer}
              onContinue={proceed}
              onHint={askHint}
            />
          ) : null}
        </div>

        <CaseFile view={view} />
      </div>
    </div>
  );
}

function Intro({ panels, index, onNext, onSkip }: { panels: string[]; index: number; onNext: () => void; onSkip: () => void }) {
  return (
    <section aria-label="Mở đầu" className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100">
      <div className="relative h-40 sm:h-56">
        <SceneArt place="counter" className="absolute inset-0 h-full w-full" />
      </div>
      <div className="space-y-5 p-4 sm:p-6">
        <p className="text-lg leading-relaxed text-white">{panels[index]}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onNext}
            className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            {index + 1 < panels.length ? "Tiếp" : "Bắt đầu điều tra"}
          </button>
          <button type="button" onClick={onSkip} className="min-h-11 px-2 text-sm font-semibold text-slate-300 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400">
            Bỏ qua
          </button>
          <span className="text-sm text-slate-300">
            {index + 1}/{panels.length}
          </span>
        </div>
      </div>
    </section>
  );
}

/** The last sentence: the accusation held, the learner finishes the detective's report. */
function Closing({
  view,
  pending,
  busy,
  board,
  onAnswer,
  onContinue,
}: {
  view: StorySnapshot["view"];
  pending: StoryAnswerResponse | null;
  busy: boolean;
  board: { tone: "ok" | "bad"; text: string } | null;
  onAnswer: (optionId: string) => void;
  onContinue: () => void;
}) {
  const q = view.question;
  return (
    <section aria-label="Câu kết" className="space-y-5 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 sm:p-6">
      {board && <p className="font-semibold text-emerald-400">{board.text}</p>}
      {pending ? (
        <>
          <p role="status" className={`font-semibold ${pending.correct ? "text-emerald-400" : "text-rose-400"}`}>
            {pending.correct ? "Chính xác." : "Chưa đúng. Thử lại nhé."}
          </p>
          <button
            type="button"
            onClick={onContinue}
            className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            {pending.correct ? "Xem kết quả" : "Thử lại"}
          </button>
        </>
      ) : (
        q && (
          <>
            <h2 className="text-lg font-bold leading-snug text-white sm:text-xl">{q.prompt}</h2>
            <ChoiceList question={q} disabled={busy} onPick={onAnswer} />
          </>
        )
      )}
    </section>
  );
}

/** Clues found and how each suspect feels, always at hand. A fold-out on a phone, a column on a desktop. */
function CaseFile({ view }: { view: StorySnapshot["view"] }) {
  const body = (
    <div className="space-y-5">
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Manh mối ({view.clues.length})</h2>
        {view.clues.length === 0 ? (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Chưa có manh mối nào.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {view.clues.map((c) => (
              <li key={c.id} className="text-sm text-slate-800 dark:text-slate-200">
                {c.text}
                <span className="block text-slate-600 dark:text-slate-400">{c.textVi}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Nghi phạm</h2>
        <ul className="mt-2 space-y-1.5">
          {view.suspects.map((s) => (
            <li key={s.id} className="flex justify-between gap-3 text-sm text-slate-800 dark:text-slate-200">
              <span>
                {s.name} <span className="text-slate-600 dark:text-slate-400">· {s.roleVi}</span>
              </span>
              <span className="shrink-0 text-slate-600 dark:text-slate-400">{rapportLabel(view.rapport[s.id])}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
  return (
    <>
      <details className="rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700 lg:hidden">
        <summary className="min-h-11 cursor-pointer py-2 font-bold text-slate-900 dark:text-white">Hồ sơ vụ án · {view.clues.length} manh mối</summary>
        <div className="pt-2">{body}</div>
      </details>
      <aside aria-label="Hồ sơ vụ án" className="hidden lg:block">
        {body}
      </aside>
    </>
  );
}
