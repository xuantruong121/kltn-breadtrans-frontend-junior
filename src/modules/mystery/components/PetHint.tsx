"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { CompanionPet2D } from "@/modules/pet/components/CompanionPet2D";
import { useCompanionPetRuntime } from "@/modules/pet/useCompanionPetRuntime";
import { getSpeciesIdFromPetName } from "@/modules/pet/types";

export type HintShown = { questionId: string; promptVi: string; linesVi: string[] };

/**
 * The learner's pet is the detective's assistant. A hint costs a star's worth
 * of points, so the pet says how many are left; what it says back is the
 * Vietnamese for the question and for what was said.
 */
export function PetHint({
  hintsLeft,
  hinted,
  questionId,
  shown,
  busy,
  disabled,
  onAsk,
}: {
  hintsLeft: number;
  hinted: boolean;
  questionId: string;
  shown: HintShown | null;
  busy: boolean;
  disabled: boolean;
  onAsk: () => void;
}) {
  const { pet } = useCompanionPetRuntime();
  const speciesId = getSpeciesIdFromPetName(pet?.name);
  const mine = shown && shown.questionId === questionId ? shown : null;
  const canAsk = !disabled && !busy && (hinted || hintsLeft > 0);
  return (
    <div className="flex items-start gap-3 border-t border-slate-700 pt-4">
      <CompanionPet2D speciesId={speciesId} state="learning" level={pet?.level ?? 1} size="sm" className="!h-16 !w-16 shrink-0" />
      <div className="min-w-0 flex-1">
        {mine ? (
          <div className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-100" role="status">
            <p className="font-semibold text-amber-300">{mine.promptVi}</p>
            {mine.linesVi.map((l) => (
              <p key={l} className="mt-1 text-slate-300">
                {l}
              </p>
            ))}
            <p className="mt-1 text-xs text-slate-300">Một đáp án sai đã được loại.</p>
          </div>
        ) : (
          <p className="text-sm text-slate-300">{hintsLeft > 0 ? "Bí rồi? Thú ảo dịch giúp và loại một đáp án sai." : "Thú ảo hết lượt gợi ý cho vụ này."}</p>
        )}
        <button
          type="button"
          onClick={onAsk}
          disabled={!canAsk}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-500/60 px-3 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-500/10 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Hỏi thú ảo · còn {hintsLeft}
        </button>
      </div>
    </div>
  );
}
