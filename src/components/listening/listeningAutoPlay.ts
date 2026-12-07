/**
 * Auto-play after "Câu tiếp theo" (owner 2026-11-12): the next question's
 * audio starts by itself, unless it is the same recording the learner just
 * heard. Several questions of a dialogue share one published track, and
 * replaying the whole conversation on every question would get in the way.
 *
 * Pure: no React, no I/O.
 */

/**
 * Identifies the recording behind a question's audio URL. A published
 * artifact is identified by its id. Otherwise the URL without its query
 * string, because a signed URL carries a new signature on every request.
 */
export function audioTrackKey(url: string, artifactId?: number | null): string {
  if (typeof artifactId === "number" && Number.isFinite(artifactId)) {
    return `artifact:${artifactId}`;
  }
  const queryStart = url.indexOf("?");
  return queryStart === -1 ? url : url.slice(0, queryStart);
}

export function shouldAutoPlay(input: {
  requested: boolean;
  previousTrackKey: string | null | undefined;
  trackKey: string;
}): boolean {
  if (!input.requested) return false;
  return input.previousTrackKey !== input.trackKey;
}

export type QuestionAudioDecision = {
  /**
   * keep: the same recording stays loaded, so its position, speed and play
   * state carry over. restart: same recording, replayed from 00:00. load: a
   * different recording replaces the one in the player.
   */
  action: "keep" | "restart" | "load";
  play: boolean;
};

/**
 * What the player does once the audio of a newly shown question is known.
 * `loadedTrackKey` is the recording currently in the player (null when none,
 * or when it must be fetched again after a retry or a new audio version).
 * `requested` is true only after "Câu tiếp theo". `autoReplay` is the learner's
 * choice to hear a shared recording again from the start on every such press.
 */
export function decideQuestionAudio(input: {
  loadedTrackKey: string | null | undefined;
  trackKey: string;
  requested: boolean;
  autoReplay: boolean;
}): QuestionAudioDecision {
  const sameRecording = input.loadedTrackKey === input.trackKey;
  if (!sameRecording) {
    return {
      action: "load",
      play: shouldAutoPlay({
        requested: input.requested,
        previousTrackKey: input.loadedTrackKey,
        trackKey: input.trackKey,
      }),
    };
  }
  if (input.requested && input.autoReplay) return { action: "restart", play: true };
  return { action: "keep", play: false };
}

/** The part of `Storage` the preference needs; lets tests pass a plain object. */
export type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

export const AUTO_REPLAY_STORAGE_KEY = "breadtrans:listening-auto-replay";

function browserStorage(): PreferenceStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Reading localStorage itself throws when the browser blocks site data.
    return null;
  }
}

/** Off unless the learner turned it on; a blocked or missing storage means off. */
export function readAutoReplayPreference(
  storage: PreferenceStorage | null = browserStorage(),
): boolean {
  try {
    return storage?.getItem(AUTO_REPLAY_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeAutoReplayPreference(
  enabled: boolean,
  storage: PreferenceStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(AUTO_REPLAY_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // The choice then lasts only until the page closes.
  }
}
