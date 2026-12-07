/**
 * A daily or weekly quest advances only for a practice that was really done
 * (owner 2026-12-07): at least 50 percent, or 5 out of 10 for Speaking. A
 * Listening quiz with every question skipped used to finish "Luyện nghe 1
 * bài". XP, Bánh Mì and the learning history do not depend on it.
 *
 * The Backend decides (daily-quest-catalog.ts, QUEST_MIN_PERCENT); this copy
 * only tells the learner why a result did not count. Keep both at the same
 * number.
 */
export const QUEST_MIN_PERCENT = 50;

const NOTE_PERCENT =
  "Bài này chưa đạt 50% nên chưa tính vào nhiệm vụ. Làm lại để được tính.";
const NOTE_SPEAKING =
  "Bài này chưa đạt 5/10 nên chưa tính vào nhiệm vụ. Làm lại để được tính.";

/** The note under a Listening, Reading or Writing result, or null when it counted or the score is unknown. */
export function quizQuestNote(percent: number | null | undefined): string | null {
  if (typeof percent !== "number" || !Number.isFinite(percent)) return null;
  return percent < QUEST_MIN_PERCENT ? NOTE_PERCENT : null;
}

/** The note under a Speaking result. `overallScore` is 0-10 (older rows hold a percent). */
export function speakingQuestNote(overallScore: number | null | undefined): string | null {
  if (typeof overallScore !== "number" || !Number.isFinite(overallScore)) return null;
  const percent = overallScore > 10 ? overallScore : overallScore * 10;
  return percent < QUEST_MIN_PERCENT ? NOTE_SPEAKING : null;
}

/**
 * The percent a Writing result counts with: a picture or a single task by its
 * own grade; a multi-task exercise only when it is complete, by the exercise
 * percent (earlier tasks earn nothing on their own), otherwise unknown.
 */
export function writingQuestPercent(input: {
  score: number | null | undefined;
  maxScore: number | null | undefined;
  isPicture: boolean;
  exercise?: { total: number; complete: boolean; percent: number | null } | null;
}): number | null {
  const { score, maxScore, isPicture, exercise } = input;
  if (!isPicture && exercise && exercise.total > 1)
    return exercise.complete ? exercise.percent : null;
  if (typeof score !== "number" || typeof maxScore !== "number" || maxScore <= 0)
    return null;
  return Math.round((score / maxScore) * 100);
}
