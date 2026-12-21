import { bumpStampRaw, GREETING_STAMP_KEY } from "./petGreeting";

// When the learner was last on the site. localStorage, with a memory copy for
// the tab when storage is blocked.
let stampMemory: string | null = null;

export function readStamp(): string | null {
  try {
    return window.localStorage.getItem(GREETING_STAMP_KEY);
  } catch {
    return stampMemory;
  }
}

export function writeStamp(value: string) {
  stampMemory = value;
  try {
    window.localStorage.setItem(GREETING_STAMP_KEY, value);
  } catch {
    /* storage blocked: memory keeps it for this tab */
  }
}

/** Refreshes this learner's stamp if there is one; never creates it. */
export function touchPresence(userId: string, nowMs: number, dayKey: string) {
  const next = bumpStampRaw(readStamp(), userId, nowMs, dayKey);
  if (next) writeStamp(next);
}
