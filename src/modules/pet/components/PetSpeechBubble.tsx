"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { PetNudgeContent } from "./PetNudgeContent";
import type { PetNudge } from "../dialogueLogic";
import { bubbleCloseDelay } from "../petRoam";

export interface PetSpeechBubbleProps {
  dialogue: PetNudge | null;
  isVisible: boolean;
  onDismiss: () => void;
  /** Feeds the pet; the "Cho ăn" button calls it. */
  onFeed?: () => void;
  feedDisabled?: boolean;
  /** The pet walks about here (the dashboard), so a bubble must not stay open for ever. */
  stage?: boolean;
}

export function PetSpeechBubble({ dialogue, isVisible, onDismiss, onFeed, feedDisabled, stage = false }: PetSpeechBubbleProps) {
  // The parent passes a new function on every render; the timer must not restart for that.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });
  const line = isVisible && dialogue ? dialogue.text : null;
  // A pointer or the keyboard focus on the bubble holds it open, so it never closes under a click.
  // Held per line, so a bubble that vanished under the pointer does not hold the next one.
  const [heldLine, setHeldLine] = useState<string | null>(null);
  const held = line !== null && heldLine === line;
  useEffect(() => {
    if (!line || held) return;
    const delay = bubbleCloseDelay({ wide: window.matchMedia("(min-width: 640px)").matches, stage });
    if (delay === null) return;
    const timer = setTimeout(() => dismissRef.current(), delay);
    return () => clearTimeout(timer);
  }, [line, held, stage]);

  return (
    <AnimatePresence>
      {isVisible && dialogue && (
        <motion.div
          role="dialog"
          aria-live="polite"
          aria-label={dialogue.header}
          onMouseEnter={() => setHeldLine(line)}
          onMouseLeave={() => setHeldLine(null)}
          onFocus={() => setHeldLine(line)}
          onBlur={() => setHeldLine(null)}
          initial={{ opacity: 0, y: 10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.95 }}
          transition={{ type: "spring", stiffness: 400, damping: 25 }}
          className="[@media(max-height:520px)]:hidden! absolute bottom-[calc(100%+14px)] right-0 w-72 sm:w-84 max-w-[calc(100vw-2.5rem)] bg-white dark:bg-slate-900 border-2 border-amber-300/90 dark:border-amber-500/40 shadow-2xl rounded-3xl p-4 sm:p-5 z-50 select-none after:content-[''] after:absolute after:bottom-[-9px] after:right-5 sm:after:right-6 after:w-4.5 after:h-4.5 after:bg-white dark:after:bg-slate-900 after:border-b-2 after:border-r-2 after:border-amber-300/90 dark:after:border-amber-500/40 after:rotate-45"
        >
          <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-amber-100/80 dark:border-slate-800">
            <span className="font-bold text-sm sm:text-base text-amber-900 dark:text-amber-300">{dialogue.header}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng hội thoại"
              className="size-7 -mr-1 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <PetNudgeContent dialogue={dialogue} onFeed={onFeed} feedDisabled={feedDisabled} onAction={onDismiss} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default PetSpeechBubble;
