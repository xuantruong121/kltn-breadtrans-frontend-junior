/**
 * What changed between two recordings of the same Speaking exercise. Pure: the
 * page loads both graded results and draws what this returns.
 */
import type {
  ContentError,
  PronunciationAssessmentData,
  WordAssessmentItem,
} from "@/lib/api/services/speaking.service";

/** Under this accuracy a word is marked on the result, so it counts as wrong. */
export const PASS_SCORE = 80;

export type ComparedWord = {
  word: string;
  before: number | null;
  after: number | null;
  beforeOmitted: boolean;
  afterOmitted: boolean;
};

export type PartScore = { label: string; before: number; after: number };

export type AttemptComparison = {
  words: {
    fixed: ComparedWord[];
    still: ComparedWord[];
    fresh: ComparedWord[];
    /** Lost 10 points or more but still at or above the pass mark. */
    slipped: ComparedWord[];
  };
  /** Read aloud only: accuracy, fluency and completeness, before and after. */
  scores: PartScore[];
  /** The part that fell most, when it fell by 3 points or more. */
  mainDrop: PartScore | null;
  /** Wrong words per sentence; empty unless the read-aloud text has several. */
  sentences: Array<{ text: string; before: number; after: number }>;
  /** Free answers only. */
  free: null | {
    pronunciation: { before: number; after: number } | null;
    content: { before: number; after: number } | null;
    grammar: { before: string; after: string } | null;
    fixedErrors: ContentError[];
    remainingErrors: ContentError[];
  };
};

/** A word this much lower than last time is named even when it passes. */
const SLIP_POINTS = 10;
/** A part score must fall this far before it is called the reason. */
const DROP_POINTS = 3;

const omitted = (w: WordAssessmentItem) => w.errorType === "Omission" || w.errorType === "Unspoken";
const wrong = (w: WordAssessmentItem) => omitted(w) || (w.accuracyScore ?? 0) < PASS_SCORE;
const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const spelled = (word: string) => bare(word).toLowerCase();

export function wordProblemLabel(isOmitted: boolean, score: number | null): string {
  return isOmitted ? "bỏ sót" : `đọc chưa đúng ${Math.round(score ?? 0)}%`;
}

/**
 * Words with the same note share one line ("bỏ sót: is, open, from"), so a
 * recording that skipped most of the text is one line, not one per word.
 * Groups and the words in them keep the order they first appear in.
 */
export function groupWordsByNote(
  words: ComparedWord[],
  describe: (w: ComparedWord) => string,
): Array<{ note: string; words: string[] }> {
  const groups = new Map<string, string[]>();
  for (const w of words) {
    const note = describe(w);
    const list = groups.get(note);
    if (list) list.push(w.word);
    else groups.set(note, [w.word]);
  }
  return [...groups].map(([note, names]) => ({ note, words: names }));
}

/**
 * Read aloud: the text is the same, so the n-th "the" meets the n-th "the".
 * A free answer says other words: one entry per spelling, its worst reading.
 */
function byKey(words: WordAssessmentItem[], scripted: boolean): Map<string, WordAssessmentItem> {
  const map = new Map<string, WordAssessmentItem>();
  const seen = new Map<string, number>();
  for (const w of words) {
    const name = spelled(w.word);
    if (!name) continue;
    if (scripted) {
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      map.set(`${name}#${n}`, w);
    } else {
      const known = map.get(name);
      if (!known || (w.accuracyScore ?? 0) < (known.accuracyScore ?? 0)) map.set(name, w);
    }
  }
  return map;
}

function compareWords(
  current: WordAssessmentItem[],
  previous: WordAssessmentItem[],
  scripted: boolean,
): AttemptComparison["words"] {
  const result: AttemptComparison["words"] = { fixed: [], still: [], fresh: [], slipped: [] };
  const before = byKey(previous, scripted);
  for (const [key, now] of byKey(current, scripted)) {
    const then = before.get(key);
    const entry: ComparedWord = {
      word: bare(now.word),
      before: then?.accuracyScore ?? null,
      after: now.accuracyScore ?? null,
      beforeOmitted: then ? omitted(then) : false,
      afterOmitted: omitted(now),
    };
    if (wrong(now)) (then && wrong(then) ? result.still : result.fresh).push(entry);
    else if (then && wrong(then)) result.fixed.push(entry);
    else if (then && (then.accuracyScore ?? 0) - (now.accuracyScore ?? 0) >= SLIP_POINTS) result.slipped.push(entry);
  }
  return result;
}

/** The grader keeps one word per space-separated token of the text, in order. */
function compareSentences(
  current: WordAssessmentItem[],
  previous: WordAssessmentItem[],
  targetText: string,
): AttemptComparison["sentences"] {
  const sentences = (targetText.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean);
  const sizes = sentences.map((s) => s.split(/\s+/).length);
  const total = sizes.reduce((sum, n) => sum + n, 0);
  if (sentences.length < 2 || current.length !== total || previous.length !== total) return [];
  let start = 0;
  return sentences.map((text, i) => {
    const end = start + sizes[i];
    const row = {
      text,
      before: previous.slice(start, end).filter(wrong).length,
      after: current.slice(start, end).filter(wrong).length,
    };
    start = end;
    return row;
  });
}

const PARTS = [
  ["Chính xác", "accuracyScore"],
  ["Trôi chảy", "fluencyScore"],
  ["Đầy đủ", "completenessScore"],
] as const;

function comparePartScores(
  current: PronunciationAssessmentData,
  previous: PronunciationAssessmentData,
): { scores: PartScore[]; mainDrop: PartScore | null } {
  const scores: PartScore[] = [];
  for (const [label, key] of PARTS) {
    const before = previous[key];
    const after = current[key];
    if (typeof before === "number" && typeof after === "number") {
      scores.push({ label, before: Math.round(before), after: Math.round(after) });
    }
  }
  const worst = [...scores].sort((a, b) => a.after - a.before - (b.after - b.before))[0];
  return { scores, mainDrop: worst && worst.before - worst.after >= DROP_POINTS ? worst : null };
}

const pair = <T>(before: T | undefined, after: T | undefined) =>
  before === undefined || after === undefined ? null : { before, after };

const spokenText = (text: string) => ` ${text.split(/\s+/).map(spelled).filter(Boolean).join(" ")} `;

function compareFree(
  current: PronunciationAssessmentData,
  previous: PronunciationAssessmentData,
): NonNullable<AttemptComparison["free"]> {
  const said = spokenText(current.transcript ?? "");
  const has = (phrase: string) => said.includes(spokenText(phrase));
  const errors = previous.contentErrors ?? [];
  return {
    pronunciation: pair(previous.pronunciationScore, current.pronunciationScore),
    content: pair(previous.contentScore, current.contentScore),
    grammar: pair(previous.contentGrammar, current.contentGrammar),
    // Said neither way this time: nothing is claimed about it.
    fixedErrors: errors.filter((e) => !has(e.original) && has(e.corrected)),
    remainingErrors: errors.filter((e) => has(e.original)),
  };
}

export function compareSpeakingAttempts(
  current: PronunciationAssessmentData | null | undefined,
  previous: PronunciationAssessmentData | null | undefined,
  { scripted, targetText }: { scripted: boolean; targetText: string },
): AttemptComparison | null {
  if (!current || !previous || current.isSilentOrNoSpeech || previous.isSilentOrNoSpeech) return null;
  const now = current.words ?? [];
  const then = previous.words ?? [];
  const heard = now.length > 0 && then.length > 0;
  return {
    words: heard ? compareWords(now, then, scripted) : { fixed: [], still: [], fresh: [], slipped: [] },
    ...(scripted ? comparePartScores(current, previous) : { scores: [], mainDrop: null }),
    sentences: heard && scripted ? compareSentences(now, then, targetText) : [],
    free: scripted ? null : compareFree(current, previous),
  };
}
