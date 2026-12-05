import { resolveExamRuntimeBinding, type ExamProductLink } from "./canonicalExamRoute.ts";

type LrAttempt = { exam: { id: number }; mode: string; status: string };
type AssessmentAttempt = { assessmentId: number; status: string };

/**
 * Exam (product) ids the learner has sat to the end. GET /exams is public and
 * carries nothing about the learner, so this joins it with the two histories.
 * Part practice does not count as having done the exam.
 */
export function completedExamIds(
  products: ExamProductLink[],
  lrHistory: LrAttempt[],
  assessmentHistory: AssessmentAttempt[],
): Set<number> {
  const done = new Set<number>();
  for (const product of products) {
    const binding = resolveExamRuntimeBinding(product);
    if (!binding) continue;
    const sat =
      binding.kind === "LR"
        ? lrHistory.some((a) => a.exam.id === binding.examSetId && a.mode === "FULL_TEST" && a.status === "SUBMITTED")
        : assessmentHistory.some((a) => a.assessmentId === binding.assessmentId && a.status === "COMPLETED");
    if (sat) done.add(product.id);
  }
  return done;
}
