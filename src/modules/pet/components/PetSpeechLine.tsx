"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { usePetReply } from "../petReplyStore";
import { PetHungerLine } from "./PetHungerLine";

/**
 * What the pet says inside its own card (dashboard card, pet page): its answer to
 * the last feed while that is fresh, otherwise the hunger line. The floating pet
 * and its bubble are not shown on those pages, so this is where the learner hears
 * the pet. The feed button sits right beside it, so only a link action is drawn.
 */
export function PetSpeechLine({
  satietyState,
  balance,
  feedCost,
}: {
  satietyState?: string;
  balance: number;
  feedCost: number;
}) {
  const { reply, clear } = usePetReply();
  if (!reply) return <PetHungerLine satietyState={satietyState} balance={balance} feedCost={feedCost} />;
  const action = reply.action;
  return (
    <div
      role="status"
      data-pet-reply={reply.kind}
      className="rounded-2xl rounded-tl-sm border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold leading-relaxed text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <p>{reply.text}</p>
      {action?.type === "link" && (
        <Link
          href={action.url}
          onClick={clear}
          className="mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-bold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
        >
          {action.label}
          <ChevronRight size={15} strokeWidth={2.25} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
