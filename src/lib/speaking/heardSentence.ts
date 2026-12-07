/**
 * "Hệ thống nghe được" for a free Speaking answer: what the speech service
 * heard, word by word, set against the corrected sentence the grader wrote.
 *
 * Azure cannot flag a word it heard as another valid word ("tour" heard as
 * "to" still scores 98), so the corrected sentence is the only thing that
 * shows it. Everything here is pure; the card only draws it.
 */
import { normalizeWordForMatching } from "./speakingWordMatching.ts";

export type WordScore = { word: string; accuracyScore?: number | null };
export type AccuracyTier = "good" | "fair" | "poor" | "none";

export interface HeardToken {
  /** As written in the sentence, punctuation included. */
  display: string;
  /** Lower case, no surrounding punctuation. */
  norm: string;
  /** A plain English word that can be pronounced and looked up; null for "5:00" and the like. */
  lookup: string | null;
  /** Azure accuracy 0-100, or null when the word has none. */
  accuracy: number | null;
}

export interface SentenceChange {
  heard: string | null;
  corrected: string | null;
}

export const ACCURACY_GOOD_FROM = 80;
export const ACCURACY_FAIR_FROM = 60;

const LOOKUP_WORD = /^[a-z][a-z'-]{0,29}$/;
// A figure and its spelling are the same thing said two ways; "5" against "five" is no mistake.
const NUMBER_WORDS = new Set(
  (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen " +
    "fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty " +
    "sixty seventy eighty ninety hundred thousand million first second third"
  ).split(" "),
);

export function accuracyTier(accuracy: number | null | undefined): AccuracyTier {
  if (typeof accuracy !== "number" || !Number.isFinite(accuracy)) return "none";
  if (accuracy >= ACCURACY_GOOD_FROM) return "good";
  if (accuracy >= ACCURACY_FAIR_FROM) return "fair";
  return "poor";
}

function toToken(display: string, accuracy: number | null): HeardToken {
  const norm = normalizeWordForMatching(display);
  return {
    display,
    norm,
    lookup: LOOKUP_WORD.test(norm) ? norm : null,
    accuracy,
  };
}

/** Words of a sentence, split on spaces, with no score. */
export function tokenizeSentence(sentence: string): HeardToken[] {
  return sentence
    .split(/\s+/)
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .map((part) => toToken(part, null));
}

const hasDigit = (norm: string) => /\d/.test(norm);
const isNumeric = (norm: string) => hasDigit(norm) || NUMBER_WORDS.has(norm);

/**
 * The heard sentence with each word's Azure accuracy. The scored words come
 * in the order spoken, so they are matched forward; a word that finds no
 * partner within a short look-ahead (figures such as "5:00" are scored under
 * another spelling) keeps no score and the pointer stays put.
 */
export function alignHeardWords(
  transcript: string | null | undefined,
  words: WordScore[] | null | undefined,
): HeardToken[] {
  const tokens = tokenizeSentence(transcript ?? "");
  const scored = Array.isArray(words) ? words : [];
  const LOOKAHEAD = 3;
  let pointer = 0;
  return tokens.map((token) => {
    if (hasDigit(token.norm)) return token;
    for (
      let i = pointer;
      i < Math.min(scored.length, pointer + LOOKAHEAD);
      i++
    ) {
      if (normalizeWordForMatching(scored[i].word) !== token.norm) continue;
      pointer = i + 1;
      const score = scored[i].accuracyScore;
      return {
        ...token,
        accuracy: typeof score === "number" && Number.isFinite(score) ? score : null,
      };
    }
    return token;
  });
}

export interface SentenceDiff {
  /** Same length as the heard tokens: true where the word differs from the corrected sentence. */
  heardDiffers: boolean[];
  correctedTokens: HeardToken[];
  correctedDiffers: boolean[];
  changes: SentenceChange[];
}

/**
 * Heard words against the corrected sentence, by longest common subsequence.
 * Figures and number words are never marked, on either side.
 */
export function diffAgainstCorrected(
  heard: HeardToken[],
  correctedSentence: string | null | undefined,
): SentenceDiff {
  const correctedTokens = tokenizeSentence(correctedSentence ?? "");
  const heardDiffers = heard.map(() => false);
  const correctedDiffers = correctedTokens.map(() => false);
  const changes: SentenceChange[] = [];
  if (!correctedTokens.length || !heard.length)
    return { heardDiffers, correctedTokens, correctedDiffers, changes };

  const n = heard.length;
  const m = correctedTokens.length;
  const table: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i][j] =
        heard[i].norm === correctedTokens[j].norm
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);

  let i = 0;
  let j = 0;
  let runHeard: number[] = [];
  let runCorrected: number[] = [];
  const flush = () => {
    const h = runHeard.filter((k) => !isNumeric(heard[k].norm));
    const c = runCorrected.filter((k) => !isNumeric(correctedTokens[k].norm));
    h.forEach((k) => (heardDiffers[k] = true));
    c.forEach((k) => (correctedDiffers[k] = true));
    for (let k = 0; k < Math.max(h.length, c.length); k++)
      changes.push({
        heard: k < h.length ? heard[h[k]].norm : null,
        corrected: k < c.length ? correctedTokens[c[k]].norm : null,
      });
    runHeard = [];
    runCorrected = [];
  };
  while (i < n || j < m) {
    if (i < n && j < m && heard[i].norm === correctedTokens[j].norm) {
      flush();
      i++;
      j++;
    } else if (j >= m || (i < n && table[i + 1][j] >= table[i][j + 1])) {
      runHeard.push(i++);
    } else {
      runCorrected.push(j++);
    }
  }
  flush();
  return { heardDiffers, correctedTokens, correctedDiffers, changes };
}

/** One line in Vietnamese saying what differs and why it may have happened. */
export function heardWordNote(change: SentenceChange): string {
  if (change.heard && change.corrected) {
    // "start" / "starts" is a word-form slip; "to" / "tour" only share a prefix.
    const [short, long] =
      change.heard.length <= change.corrected.length
        ? [change.heard, change.corrected]
        : [change.corrected, change.heard];
    const sameStem =
      short.length >= 4 && long.length - short.length <= 2 && long.startsWith(short);
    return sameStem
      ? `Hệ thống nghe là "${change.heard}", câu đúng là "${change.corrected}". Kiểm tra dạng của từ (số ít, số nhiều, thì) và âm cuối.`
      : `Hệ thống nghe là "${change.heard}", câu đúng là "${change.corrected}". Có thể do phát âm chưa rõ hoặc dùng sai từ.`;
  }
  if (change.heard)
    return `Từ "${change.heard}" không có trong câu đúng. Có thể là từ thừa hoặc nghe nhầm.`;
  return `Câu đúng có từ "${change.corrected}" nhưng hệ thống không nghe thấy. Có thể bạn đã bỏ sót hoặc nói chưa rõ.`;
}

export const MAX_IPA_WORDS = 40;

/**
 * The plain English words of these texts that the IPA endpoint can answer,
 * lower case, each once, in the order met, at most MAX_IPA_WORDS (its limit).
 */
export function wordsForIpa(
  texts: Array<string | null | undefined>,
): string[] {
  const seen = new Set<string>();
  for (const text of texts) {
    for (const token of tokenizeSentence(text ?? "")) {
      if (!token.lookup || seen.has(token.lookup)) continue;
      seen.add(token.lookup);
      if (seen.size >= MAX_IPA_WORDS) return [...seen];
    }
  }
  return [...seen];
}
