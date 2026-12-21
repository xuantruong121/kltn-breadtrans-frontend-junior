"use client";

import { useEffect } from "react";
import { vietnamDateKey } from "./petGreeting";
import { touchPresence } from "./petGreetingStore";

/** How often the "last on the site" time is refreshed while a tab is in view. */
export const PRESENCE_BEAT_MS = 60_000;

/**
 * Keeps the greeting stamp fresh on every student page, whether or not the pet
 * is on screen. Without it, a long stay in a practice room or an exam (where
 * the pet is hidden) would make the dashboard greet again on the way back.
 */
export function useLearnerPresence(userId: string | number | null | undefined) {
  useEffect(() => {
    if (userId == null || userId === "") return;
    const id = String(userId);
    const beat = () => {
      if (document.hidden) return;
      const now = new Date();
      touchPresence(id, now.getTime(), vietnamDateKey(now));
    };
    beat();
    const timer = window.setInterval(beat, PRESENCE_BEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [userId]);
}
