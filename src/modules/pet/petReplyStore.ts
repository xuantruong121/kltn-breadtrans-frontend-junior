"use client";

import { useEffect } from "react";
import { create } from "zustand";

import type { PetNudge } from "./dialogueLogic.ts";

/** How long the pet's answer to a feed stays on screen. */
export const PET_REPLY_MS = 12_000;

interface PetReplyState {
  reply: PetNudge | null;
  /** Bumped on every reply so a new answer restarts the timer. */
  token: number;
  setReply: (reply: PetNudge) => void;
  clear: () => void;
}

/**
 * The pet's answer to the last feed. Feeding can happen on the floating pet,
 * the dashboard card or the pet page; each sets the reply and every place the
 * pet speaks reads it from here.
 */
export const usePetReplyStore = create<PetReplyState>((set) => ({
  reply: null,
  token: 0,
  setReply: (reply) => set((state) => ({ reply, token: state.token + 1 })),
  clear: () => set({ reply: null }),
}));

/** The current answer, cleared by itself after PET_REPLY_MS. */
export function usePetReply() {
  const reply = usePetReplyStore((state) => state.reply);
  const token = usePetReplyStore((state) => state.token);
  const clear = usePetReplyStore((state) => state.clear);
  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(clear, PET_REPLY_MS);
    return () => clearTimeout(timer);
  }, [reply, token, clear]);
  return { reply, clear };
}
