import axiosClient from "@/lib/api/axiosClient";

/**
 * Thám Tử Bánh Mì: the detective game. The server holds the answer keys and
 * the learner's place in the case; the client only ever sees the current
 * scene, so nothing here carries a "correct" field.
 */
export type StoryPhase = "investigate" | "accuse" | "closing" | "solved";
export type StepKind = "interrogate" | "listen" | "search" | "read";
export type SpeakerId = "hana" | "ben" | "cora" | "victor" | "narrator";
export type SuspectId = "ben" | "cora" | "victor";
export type StoryPlace = "counter" | "phone" | "kitchen" | "desk" | "back-door" | "office";
export type CaseStatus = "NEW" | "IN_PROGRESS" | "SOLVED";

export type StoryLineOut = { id: string; speaker: SpeakerId; text: string; textVi: string };
export type StoryClueOut = { id: string; text: string; textVi: string };

export type StoryView = {
  caseId: string;
  title: string;
  phase: StoryPhase;
  step: {
    id: string;
    kind: StepKind;
    place: StoryPlace;
    title: string;
    index: number;
    count: number;
    lines: { id: string; speaker: SpeakerId; text: string }[];
    items: { id: string; label: string }[];
  } | null;
  question: { id: string; prompt: string; options: { id: string; text: string }[] } | null;
  clues: StoryClueOut[];
  suspects: { id: SuspectId; name: string; role: string; roleVi: string }[];
  rapport: Record<string, number>;
  hintsLeft: number;
  mistakes: number;
  hintsUsed: number;
  hinted: boolean;
};

export type StoryResult = {
  stars: 1 | 2 | 3;
  ending: { text: string; textVi: string; epilogue: { text: string; textVi: string } | null };
  words: { en: string; vi: string }[];
  mistakes: number;
  hintsUsed: number;
  accuseMisses: number;
  errors: number;
};

export type StorySnapshot = {
  status: CaseStatus;
  bestStars: number | null;
  introVi: string[];
  view: StoryView;
  result: StoryResult | null;
};

export type StoryAnswerResponse = StorySnapshot & {
  correct: boolean;
  reply: StoryLineOut | null;
  bonusLine: StoryLineOut | null;
  newClues: StoryClueOut[];
  stepDone: boolean;
  reward: { granted: number; firstClear: boolean } | null;
};

export type StoryHintResponse = StorySnapshot & {
  promptVi: string;
  linesVi: string[];
  struckOptionId: string | null;
};

export type StoryVerdict = "ok" | "culprit" | "proof" | "unknown_clue";
export type StoryAccuseResponse = StorySnapshot & { verdict: StoryVerdict; message: string };

export type StoryCaseListItem = {
  id: string;
  title: string;
  titleVi: string;
  level: string;
  blurbVi: string;
  steps: number;
  status: CaseStatus;
  bestStars: number | null;
  replaying: boolean;
  rewards: Record<"1" | "2" | "3", number>;
};

const base = "/games/story/cases";

export const storyService = {
  /** Whether the game is open; production keeps it shut until the owner opens it. */
  status: (): Promise<{ open: boolean }> => axiosClient.get("/games/story/status") as Promise<{ open: boolean }>,
  list: (): Promise<{ cases: StoryCaseListItem[] }> => axiosClient.get(base) as Promise<{ cases: StoryCaseListItem[] }>,
  start: (caseId: string): Promise<StorySnapshot> => axiosClient.post(`${base}/${caseId}/start`) as Promise<StorySnapshot>,
  current: (caseId: string): Promise<StorySnapshot | null> =>
    axiosClient.get(`${base}/${caseId}/current`) as Promise<StorySnapshot | null>,
  restart: (caseId: string): Promise<StorySnapshot> => axiosClient.post(`${base}/${caseId}/restart`) as Promise<StorySnapshot>,
  answer: (caseId: string, body: { questionId: string; optionId: string }): Promise<StoryAnswerResponse> =>
    axiosClient.post(`${base}/${caseId}/answer`, body) as Promise<StoryAnswerResponse>,
  hint: (caseId: string, body: { questionId: string }): Promise<StoryHintResponse> =>
    axiosClient.post(`${base}/${caseId}/hint`, body) as Promise<StoryHintResponse>,
  accuse: (caseId: string, body: { suspectId: SuspectId; clueIds: string[] }): Promise<StoryAccuseResponse> =>
    axiosClient.post(`${base}/${caseId}/accuse`, body) as Promise<StoryAccuseResponse>,
};
