"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  GREETING_STAMP_KEY,
  givenName,
  hashSeed,
  resolveGreetingSession,
  type GreetingSession,
} from "./petGreeting";
import {
  activeNudges,
  hourInVietnam,
  NUDGES_SEEN_KEY,
  parseSeen,
  pickNudge,
  recordSeen,
  type PetNudge,
  type PetNudgeQuest,
} from "./dialogueLogic";

// What the pet has said today lives in localStorage, so a reload does not repeat it.
// When storage is blocked it is kept in memory for the tab instead.
const listeners = new Set<() => void>();
let memory: string | null = null;

function readSeenRaw(): string | null {
  try {
    return window.localStorage.getItem(NUDGES_SEEN_KEY);
  } catch {
    return memory;
  }
}

function writeSeenRaw(value: string) {
  memory = value;
  try {
    window.localStorage.setItem(NUDGES_SEEN_KEY, value);
  } catch {
    /* storage blocked: memory keeps it for this tab */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab that already showed a bubble counts here too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

const serverSnapshot = () => null;
const now = () => new Date();

// When the learner was last here, so a reload is told from a new session.
let stampMemory: string | null = null;
function readStamp(): string | null {
  try {
    return window.localStorage.getItem(GREETING_STAMP_KEY);
  } catch {
    return stampMemory;
  }
}
function writeStamp(value: string) {
  stampMemory = value;
  try {
    window.localStorage.setItem(GREETING_STAMP_KEY, value);
  } catch {
    /* storage blocked: memory keeps it for this tab */
  }
}

/** How often the "last seen" time is refreshed while the learner is on the page. */
const HEARTBEAT_MS = 60_000;

export interface UsePetDialogueOptions {
  /** The pet and today's data have loaded; nothing is decided before that. */
  ready: boolean;
  /** The learner can see the bubble now; only then is the line counted as said. */
  shown: boolean;
  userId?: string | number | null;
  /** Today's date key from the server (Vietnam time). */
  dateKey?: string;
  petName: string;
  satietyState?: string;
  balance: number;
  feedCost: number;
  lastFedAt?: string | null;
  streak: number;
  activitiesCount: number;
  quests: PetNudgeQuest[];
  /** The learner's full name; the greeting uses the last word of it. */
  fullName?: string | null;
  /** The species id, for the greeting's closing line. */
  speciesId?: string;
  /**
   * The pet is answering a feed. The bubble then picks nothing new, and what is
   * true right now counts as said, so the same moment does not also pop up a
   * "I am hungry" bubble on top of the thank-you.
   */
  quiet?: boolean;
}

export function usePetDialogue(options: UsePetDialogueOptions) {
  const { ready, shown, quiet = false, dateKey = "", petName, satietyState, balance, feedCost, lastFedAt, streak, activitiesCount, quests } =
    options;
  const userId = options.userId == null ? "" : String(options.userId);
  const live = ready && userId !== "" && dateKey !== "";
  const hourVN = hourInVietnam(now());

  const raw = useSyncExternalStore(subscribe, readSeenRaw, serverSnapshot);

  // A new session (first visit, or back after a break) is greeted; a reload is not.
  const [session, setSession] = useState<{ userId: string; res: GreetingSession } | null>(null);
  if (live && session?.userId !== userId) {
    setSession({ userId, res: resolveGreetingSession(readStamp(), userId, now().getTime(), dateKey) });
  }
  const greeting = session?.userId === userId && session.res.fresh ? session.res : null;
  const greetingId = greeting?.id ?? null;
  const gapDays = greeting?.gapDays;
  const greetingStamp = session?.userId === userId ? session.res.stamp : null;
  const sessionCount = greetingStamp?.n ?? 0;
  const fullName = options.fullName;
  const speciesId = options.speciesId;
  const learnerName = useMemo(() => givenName(fullName), [fullName]);
  const seed = useMemo(() => hashSeed(`${userId}:${dateKey}`) + sessionCount, [userId, dateKey, sessionCount]);

  // Remember the visit now, keep it fresh while the page is open, and greet again
  // when the learner comes back to a tab left alone for a while.
  useEffect(() => {
    if (!live || !greetingStamp) return;
    writeStamp(JSON.stringify({ ...greetingStamp, at: Date.now(), day: dateKey }));
    const beat = () => {
      if (document.hidden) return;
      const stored = readStamp();
      const res = resolveGreetingSession(stored, userId, Date.now(), dateKey);
      if (res.fresh) {
        setSession({ userId, res });
      }
      writeStamp(JSON.stringify(res.stamp));
    };
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [live, greetingStamp, userId, dateKey]);

  const nudges = useMemo(
    () =>
      live
        ? activeNudges({
            petName,
            satietyState,
            balance,
            feedCost,
            lastFedAt,
            streak,
            hourVN,
            activitiesCount,
            quests,
            greeting: greetingId ? { id: greetingId, gapDays } : null,
            learnerName,
            speciesId,
            seed,
          })
        : [],
    [live, petName, satietyState, balance, feedCost, lastFedAt, streak, hourVN, activitiesCount, quests, greetingId, gapDays, learnerName, speciesId, seed],
  );
  const seen = useMemo(() => (live ? parseSeen(raw, userId, dateKey) : []), [live, raw, userId, dateKey]);
  const candidate = live && !quiet ? pickNudge(nudges, seen) : null;

  // The bubble holds the newest thing worth saying; a new one replaces it.
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const [closedKey, setClosedKey] = useState<string | null>(null);
  if (candidate && candidate.key !== heldKey) setHeldKey(candidate.key);

  // Once something is said, everything true right now counts as said today,
  // so the bubble comes back only when something new happens.
  const activeKeys = nudges.map((n) => n.key).join("|");
  useEffect(() => {
    if (!live || !activeKeys) return;
    if (!quiet && (!shown || !heldKey)) return;
    writeSeenRaw(recordSeen(readSeenRaw(), userId, dateKey, activeKeys.split("|")));
  }, [live, shown, quiet, heldKey, activeKeys, userId, dateKey]);

  // A held line disappears by itself once it stops being true (the pet was fed, say).
  const dialogue: PetNudge | null = heldKey ? (nudges.find((n) => n.key === heldKey) ?? null) : null;

  return {
    dialogue,
    isVisible: dialogue !== null && closedKey !== heldKey,
    dismiss: () => setClosedKey(heldKey),
  };
}

export default usePetDialogue;
