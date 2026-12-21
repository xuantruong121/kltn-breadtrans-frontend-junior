/**
 * Is a Speaking recording loud enough, and is the room too noisy?
 *
 * The recording is deliberately NOT cleaned (see micConstraints.ts: the browser's
 * noise suppression cut the soft start and end of sentences and Azure marked
 * them omitted). Instead this file measures the raw voice and tells the learner
 * what to change: move closer, speak up, find a quieter spot.
 *
 * Pure (no DOM, no Prisma): the same numbers are measured on the server
 * (speaking-audio-validator.ts) and saved in `audioQuality`, so the result page
 * judges them with the thresholds below.
 */

export const QUALITY_THRESHOLDS = {
  /** Voice (90th percentile of 20 ms frames) below this is blocked: Azure hears nothing. */
  blockSpeechDb: -46,
  /** Voice below this is sent with a "speak up" note. */
  quietSpeechDb: -38,
  /** Quietest frames (10th percentile) above this mean the room never goes quiet. */
  noisyFloorDb: -42,
  /** Share of samples at full scale. */
  clippingRatio: 0.01,
  /** Not enough audio to judge the noise floor below this. */
  minNoiseJudgeMs: 1500,
} as const;

/** 20 ms at 16 kHz; the server uses the same frame size. */
const FRAME_SAMPLES = 320;

export interface RecordingLevels {
  speechDb: number;
  noiseDb: number;
  clippingRatio: number;
  durationMs: number;
}

export type RecordingNote = "QUIET" | "NOISY" | "CLIPPED";

export interface RecordingVerdict {
  blocked: "INAUDIBLE" | null;
  notes: RecordingNote[];
}

function levelDb(sumSquare: number, count: number): number {
  const rms = Math.sqrt(sumSquare / (count || 1));
  return rms > 1e-7 ? 20 * Math.log10(rms) : -100;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return -100;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** Levels of a 16 kHz mono recording (the resampled samples, before WAV encoding). */
export function measureSamples(samples: Float32Array, sampleRate = 16000): RecordingLevels {
  const levels: number[] = [];
  let clipped = 0;
  for (let start = 0; start < samples.length; start += FRAME_SAMPLES) {
    const end = Math.min(start + FRAME_SAMPLES, samples.length);
    let sum = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i];
      sum += v * v;
      if (Math.abs(v) >= 0.99) clipped++;
    }
    levels.push(levelDb(sum, end - start));
  }
  levels.sort((a, b) => a - b);
  return {
    speechDb: percentile(levels, 0.9),
    noiseDb: percentile(levels, 0.1),
    clippingRatio: samples.length ? clipped / samples.length : 0,
    durationMs: Math.round((samples.length / sampleRate) * 1000),
  };
}

/**
 * What to tell the learner. Fields may be missing on submissions saved before
 * 2026-12-21; a missing number never produces a verdict.
 */
export function assessRecording(levels: Partial<RecordingLevels>): RecordingVerdict {
  const t = QUALITY_THRESHOLDS;
  const notes: RecordingNote[] = [];
  const { speechDb, noiseDb, clippingRatio, durationMs } = levels;

  if (typeof speechDb === "number" && speechDb < t.blockSpeechDb) {
    return { blocked: "INAUDIBLE", notes: [] };
  }
  if (typeof speechDb === "number" && speechDb < t.quietSpeechDb) notes.push("QUIET");
  if (
    typeof noiseDb === "number" &&
    noiseDb > t.noisyFloorDb &&
    typeof durationMs === "number" &&
    durationMs >= t.minNoiseJudgeMs
  ) {
    notes.push("NOISY");
  }
  if (typeof clippingRatio === "number" && clippingRatio > t.clippingRatio) notes.push("CLIPPED");
  return { blocked: null, notes };
}

/**
 * Notes for a finished submission (from the levels the server saved). The server
 * never blocks, so a recording that would have been blocked here shows as quiet.
 */
export function savedRecordingNotes(
  saved: Partial<RecordingLevels> | null | undefined,
): RecordingNote[] {
  if (!saved) return [];
  const verdict = assessRecording(saved);
  return verdict.blocked ? ["QUIET"] : verdict.notes;
}

/**
 * One line for the "compared with last time" box: this recording was noisier or
 * quieter than the last one, which can lower the score by itself.
 */
export function recordingChangeNote(
  now: RecordingNote[],
  before: RecordingNote[],
): string | null {
  const fresh = now.filter((n) => !before.includes(n));
  if (fresh.includes("NOISY")) return "Lần này phòng ồn hơn lần trước, điểm có thể thấp hơn vì vậy.";
  if (fresh.includes("QUIET")) return "Lần này giọng nhỏ hơn lần trước, điểm có thể thấp hơn vì vậy.";
  if (fresh.includes("CLIPPED")) return "Lần này giọng bị vỡ (quá to hoặc quá gần micro), điểm có thể thấp hơn vì vậy.";
  return null;
}

export const BLOCKED_TEXT: Record<"INAUDIBLE", string> = {
  INAUDIBLE: "Giọng quá nhỏ nên hệ thống không nghe được. Hãy lại gần micro, nói to hơn rồi thu lại.",
};

export const NOTE_TEXT: Record<RecordingNote, string> = {
  QUIET: "Giọng hơi nhỏ nên điểm có thể thấp hơn thực tế. Lần sau hãy lại gần micro hơn.",
  NOISY: "Phòng khá ồn nên điểm có thể thấp hơn thực tế. Hãy thử ở chỗ yên tĩnh hơn.",
  CLIPPED: "Giọng bị vỡ vì quá to hoặc quá gần micro. Lần sau hãy đứng xa micro hơn một chút.",
};

export type LiveHint = "NO_VOICE" | "TOO_QUIET" | "NOISY";

export const LIVE_HINT_TEXT: Record<LiveHint, string> = {
  NO_VOICE: "Chưa nghe thấy giọng. Hãy nói to hơn hoặc lại gần micro.",
  TOO_QUIET: "Giọng hơi nhỏ, hãy nói to hơn.",
  NOISY: "Phòng đang ồn, hãy tìm chỗ yên tĩnh hơn.",
};

/** One entry per ~100 ms while recording, in dBFS. Entries are the newest last. */
const LIVE_VOICE_WINDOW = 15; // 1.5 s
const LIVE_NOISE_WINDOW = 20; // 2 s

/**
 * Level in dBFS of the recorder chunks from `from` onward, plus the new cursor.
 * `db` is null when no new samples arrived since the cursor.
 */
export function chunkLevelDb(
  chunks: Float32Array[],
  from: number,
): { db: number | null; next: number } {
  let sum = 0;
  let count = 0;
  for (let c = from; c < chunks.length; c++) {
    const chunk = chunks[c];
    for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
    count += chunk.length;
  }
  if (count === 0) return { db: null, next: chunks.length };
  return { db: levelDb(sum, count), next: chunks.length };
}

/**
 * A hint for the live recording screen, or null. Silence at the very start is
 * normal, so nothing is said until 1.5 s of levels exist; a noisy room needs a
 * slightly longer window (2 s) because speech without a single pause also stays
 * loud. Short read-aloud sentences end soon after, so the window cannot be longer.
 */
export function liveHint(recentDb: number[]): LiveHint | null {
  if (recentDb.length < LIVE_VOICE_WINDOW) return null;
  const voice = recentDb.slice(-LIVE_VOICE_WINDOW);
  const loudest = Math.max(...voice);
  if (loudest < -55) return "NO_VOICE";
  if (loudest < -40) return "TOO_QUIET";
  if (recentDb.length >= LIVE_NOISE_WINDOW) {
    const floor = Math.min(...recentDb.slice(-LIVE_NOISE_WINDOW));
    if (floor > QUALITY_THRESHOLDS.noisyFloorDb) return "NOISY";
  }
  return null;
}
