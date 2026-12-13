"use client";

import React from "react";
import { Layers, HelpCircle, Keyboard, Mic } from "lucide-react";
import { StudyMode } from "../types/study";

interface StageTabIndicatorProps {
  currentMode: StudyMode;
  onSelectMode: (mode: StudyMode) => void;
  /** The steps this word goes through; all four when left out. */
  stages?: readonly StudyMode[];
}

const STAGES: Array<{
  id: StudyMode;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: "FLASHCARD", label: "Flashcard", icon: Layers },
  { id: "QUIZ", label: "Trắc nghiệm", icon: HelpCircle },
  { id: "TYPING", label: "Gõ từ", icon: Keyboard },
  { id: "SPEAKING", label: "Phát âm", icon: Mic },
];

export const StageTabIndicator: React.FC<StageTabIndicatorProps> = ({
  currentMode,
  onSelectMode,
  stages,
}) => {
  const shown = stages ? STAGES.filter((stage) => stages.includes(stage.id)) : STAGES;
  return (
    <nav
      // Centred by auto margins: with justify-center a row wider than the phone
      // lost its first tab off the left edge, out of reach of scrolling.
      className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto pb-1 scrollbar-none [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto"
      aria-label="Các giai đoạn làm chủ từ vựng"
    >
      {shown.map((stage) => {
        const Icon = stage.icon;
        const isActive = currentMode === stage.id;

        return (
          <button
            key={stage.id}
            type="button"
            onClick={() => onSelectMode(stage.id)}
            className={`inline-flex items-center gap-2 text-xs sm:text-sm transition-all duration-200 cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none whitespace-nowrap ${
              isActive
                ? "bg-sky-500 text-white shadow-sm font-bold rounded-full px-2.5 sm:px-5 py-2 scale-102"
                : "glass-bar bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 rounded-full px-2.5 sm:px-5 py-2 font-semibold border border-transparent dark:border-slate-700/60"
            }`}
            aria-current={isActive ? "step" : undefined}
          >
            <Icon size={16} className={`hidden sm:block ${isActive ? "text-white" : "text-slate-600 dark:text-slate-400"}`} />
            <span>{stage.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
