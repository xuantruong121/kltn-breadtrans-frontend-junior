"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readAutoReplayPreference, writeAutoReplayPreference } from "./listeningAutoPlay";

const listeners = new Set<() => void>();
// Holds the choice when the browser blocks storage, so the switch still works until the page closes.
let sessionChoice: boolean | null = null;

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getSnapshot() {
  return sessionChoice ?? readAutoReplayPreference();
}

/** The learner's "Tự phát lại khi sang câu" choice, remembered in this browser. */
export function useAutoReplayPreference(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const setEnabled = useCallback((next: boolean) => {
    sessionChoice = next;
    writeAutoReplayPreference(next);
    listeners.forEach((listener) => listener());
  }, []);
  return [enabled, setEnabled];
}
