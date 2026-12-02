"use client";

import React from "react";
import { CornerDownLeft, Delete } from "lucide-react";
import { LETTER_ROWS, type GameKey } from "@/lib/game-keyboard/keys";

const KEY =
  "flex h-11 min-w-0 items-center justify-center rounded-md bg-white/15 text-lg font-bold text-white transition-colors duration-75 active:bg-amber-500";

function Key({ label, name, className = "flex-1", onPress, children }: { label?: string; name?: string; className?: string; onPress: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={name ?? label}
      // On the way down, so quick typing is not held back, and without taking
      // the focus from the answer box.
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      // A key reached by Tab or a screen reader has no pointer.
      onClick={(e) => {
        if (e.detail === 0) onPress();
      }}
      className={`${KEY} ${className}`}
    >
      {children ?? label}
    </button>
  );
}

/**
 * The typing games' own keyboard on touch screens. It stands in the game's
 * layout (the field above shrinks to fit), so nothing covers the field and the
 * system keyboard stays closed.
 */
export function GameKeyboard({ onKey, submitLabel }: { onKey: (key: GameKey) => void; submitLabel: string }) {
  const letter = (char: string) => <Key key={char} label={char} onPress={() => onKey({ type: "char", char })} />;
  return (
    <div
      role="group"
      aria-label="Bàn phím trò chơi"
      className="shrink-0 touch-manipulation select-none space-y-1.5 border-t border-white/10 bg-black/70 px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [-webkit-touch-callout:none]"
    >
      <div className="mx-auto flex max-w-xl gap-1">{[...LETTER_ROWS[0]].map(letter)}</div>
      <div className="mx-auto flex max-w-xl gap-1 px-[5%]">{[...LETTER_ROWS[1]].map(letter)}</div>
      <div className="mx-auto flex max-w-xl gap-1">
        <Key label="'" name="Dấu nháy" onPress={() => onKey({ type: "char", char: "'" })} />
        {[...LETTER_ROWS[2]].map(letter)}
        <Key name="Xoá" className="flex-[1.6]" onPress={() => onKey({ type: "backspace" })}>
          <Delete size={22} strokeWidth={2.25} aria-hidden="true" />
        </Key>
      </div>
      <div className="mx-auto flex max-w-xl gap-1">
        <Key label="-" name="Gạch nối" className="w-14" onPress={() => onKey({ type: "char", char: "-" })} />
        <Key name="Dấu cách" className="flex-1" onPress={() => onKey({ type: "space" })}>
          <span className="text-sm font-semibold text-white/70">dấu cách</span>
        </Key>
        <Key name={submitLabel} className="w-28 gap-1.5 !bg-amber-500 text-base active:!bg-amber-600" onPress={() => onKey({ type: "enter" })}>
          <CornerDownLeft size={17} strokeWidth={2.5} aria-hidden="true" />
          {submitLabel}
        </Key>
      </div>
    </div>
  );
}
