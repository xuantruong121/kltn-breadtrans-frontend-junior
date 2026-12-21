"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { nextRoamStep, ROAM_REST_MAX_MS } from "./petRoam";

/** The first walk starts this long after the pet appears. */
const FIRST_WALK_DELAY_MS = 4000;
/** If the browser never reports the end of a walk, it counts as over this much later. */
const WALK_END_SLACK_MS = 400;

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function useDocumentHidden(): boolean {
  return useSyncExternalStore(
    (listener) => {
      document.addEventListener("visibilitychange", listener);
      return () => document.removeEventListener("visibilitychange", listener);
    },
    () => document.hidden,
    () => false,
  );
}

/** From this width the pet has room to walk; below it, it stays in its corner. */
export const ROAM_MIN_VIEWPORT = "(min-width: 768px)";

interface RoamState {
  /** px to the left of home. */
  offset: number;
  /** How long the current walk takes. */
  durationMs: number;
  moving: boolean;
  /** How long to stand still before the next walk. */
  restMs: number;
}

/**
 * Walks the pet along the bottom of the page now and then. It stands still
 * while something else wants the learner's eyes: `paused` (a bubble, the info
 * panel, a pointer on the pet, hunger) , a hidden tab, or a reduced-motion setting.
 * A walk already under way finishes; no new one starts.
 */
export function usePetRoam({ enabled, paused }: { enabled: boolean; paused: boolean }) {
  const wide = useMediaQuery(ROAM_MIN_VIEWPORT);
  const calm = useMediaQuery("(prefers-reduced-motion: reduce)");
  const hidden = useDocumentHidden();
  const roams = enabled && wide && !calm;
  const active = roams && !paused && !hidden;

  const [pos, setPos] = useState<RoamState>({ offset: 0, durationMs: 0, moving: false, restMs: FIRST_WALK_DELAY_MS });
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!active || pos.moving) return;
    const timer = setTimeout(() => {
      const step = nextRoamStep(Math.random, window.innerWidth, pos.offset);
      if (step.durationMs <= 0) {
        setPos({ ...pos, restMs: ROAM_REST_MAX_MS });
        return;
      }
      setPos({ offset: step.offset, durationMs: step.durationMs, moving: true, restMs: step.restMs });
      if (fallback.current) clearTimeout(fallback.current);
      fallback.current = setTimeout(
        () => setPos((p) => (p.moving ? { ...p, moving: false } : p)),
        step.durationMs + WALK_END_SLACK_MS,
      );
    }, pos.restMs);
    return () => clearTimeout(timer);
  }, [active, pos]);

  useEffect(() => () => {
    if (fallback.current) clearTimeout(fallback.current);
  }, []);

  const onWalkEnd = useCallback(() => setPos((p) => (p.moving ? { ...p, moving: false } : p)), []);

  // Not roaming (a phone, reduced motion, another page): the pet is at home.
  return roams
    ? { roams, offset: pos.offset, durationMs: pos.durationMs, moving: pos.moving, onWalkEnd }
    : { roams, offset: 0, durationMs: 0, moving: false, onWalkEnd };
}
