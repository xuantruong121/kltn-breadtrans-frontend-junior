/**
 * Thám Tử Bánh Mì, the parts that need no screen: who says what in which
 * voice, how a reading step splits into papers, what a tap on the board does.
 * Pure, so the node test runner can check it.
 */
import type { SpeakerId } from "../../lib/api/services/story.service.ts";

/** How many clues the accusation takes. */
export const PICK_LIMIT = 2;

/** Adds `id`, or removes it when already picked; keeps the last PICK_LIMIT. */
export function togglePick(picked: readonly string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((x) => x !== id);
  return [...picked, id].slice(-PICK_LIMIT);
}

const NAMES: Record<SpeakerId, string> = {
  hana: "Bà Hana",
  ben: "Ben",
  cora: "Cora",
  victor: "Victor Crumb",
  narrator: "Thám tử",
};

export const speakerName = (s: SpeakerId): string => NAMES[s];

/**
 * The browser voice used when a line has no recorded audio. Each speaker gets
 * their own pitch and pace, so Hana, Ben and Cora do not sound alike even on
 * the one default voice a machine may have.
 */
const VOICES: Record<SpeakerId, { pitch: number; rate: number }> = {
  hana: { pitch: 0.9, rate: 0.85 },
  ben: { pitch: 0.7, rate: 0.95 },
  cora: { pitch: 1.3, rate: 0.95 },
  victor: { pitch: 0.5, rate: 0.8 },
  narrator: { pitch: 1, rate: 0.9 },
};

export const speakerVoice = (s: SpeakerId): { pitch: number; rate: number } => VOICES[s];

/** Recorded lines live in public/story/<case>/<line>.mp3. */
export const audioUrl = (caseId: string, lineId: string): string => `/story/${caseId}/${lineId}.mp3`;

const PAPER_TITLES: Record<string, string> = { l: "Lá thư", r: "Biên lai" };

export type DocumentGroup = { key: string; title: string; items: { id: string; label: string }[] };

/** A reading step lists the lines of every paper; ids like l1, l2, r1 say which paper. */
export function documentGroups(items: readonly { id: string; label: string }[]): DocumentGroup[] {
  const groups: DocumentGroup[] = [];
  for (const item of items) {
    const m = /^([a-z])\d+$/.exec(item.id);
    const key = m ? m[1] : "";
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, title: PAPER_TITLES[key] ?? "Tài liệu", items: [] };
      groups.push(g);
    }
    g.items.push(item);
  }
  return groups;
}

/** A line or an object can be tapped only when the open question offers it. */
export function isTappable(question: { options: { id: string }[] } | null, itemId: string): boolean {
  return Boolean(question?.options.some((o) => o.id === itemId));
}

export function answerFeedback(r: { correct: boolean; stepDone: boolean; newClueCount: number }): { tone: "ok" | "bad"; text: string } {
  if (!r.correct) return { tone: "bad", text: "Chưa đúng. Thử lại nhé." };
  return {
    tone: "ok",
    text: r.newClueCount > 0 ? `Chính xác. Bạn có thêm ${r.newClueCount} manh mối.` : "Chính xác.",
  };
}

/** How a suspect feels about the learner; the numbers stay out of sight. */
export function rapportLabel(value: number | undefined): string {
  const v = value ?? 0;
  if (v < 0) return "Dè chừng";
  if (v === 0) return "Chưa quen";
  if (v === 1) return "Đã cởi mở";
  return "Tin tưởng";
}

export const starsText = (stars: number | null): string => (stars ? `${stars} sao` : "Chưa có sao");

/** A scene is told line by line, then the question comes. */
export function stageBeat(p: { lines: number; seen: number }): "line" | "question" {
  return p.seen < p.lines ? "line" : "question";
}

export const introSeenKey = (userId: number | string, caseId: string): string => `mystery:intro:${userId}:${caseId}`;
