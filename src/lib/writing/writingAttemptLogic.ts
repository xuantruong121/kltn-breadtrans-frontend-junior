/**
 * One grading attempt per submitted text. Pure: no React, no storage access.
 *
 * The server stores one grade per (learner, exercise, clientAttemptId) and
 * returns that stored grade when the same id is sent again. Reusing the id for
 * the same text means a retry after a lost response (refresh, dropped
 * connection, timeout on our side after the server finished) gets the grade
 * that was already saved instead of a second, billed grading. Editing the
 * text starts a new attempt.
 */
export type PendingWritingAttempt = { text: string; id: string };

export function attemptForSubmission(
  pending: PendingWritingAttempt | null,
  text: string,
  newId: () => string,
): PendingWritingAttempt {
  const normalized = text.trim();
  return pending && pending.text === normalized
    ? pending
    : { text: normalized, id: newId() };
}

export function parsePendingAttempt(raw: string | null): PendingWritingAttempt | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingWritingAttempt>;
    return typeof value.text === "string" && typeof value.id === "string" && value.id
      ? { text: value.text, id: value.id }
      : null;
  } catch {
    return null;
  }
}

/**
 * The server answers 409 ATTEMPT_IN_PROGRESS to a request for an attempt whose
 * grading another request is still running (a refresh, a second tab). Any
 * other 409 is a different problem.
 */
export function isAttemptInProgress(error: unknown): boolean {
  const response = (error as { response?: { status?: number; data?: { error?: unknown } } } | null)?.response;
  return response?.status === 409 && response.data?.error === "ATTEMPT_IN_PROGRESS";
}

/**
 * Runs a submit and, while the server says the same attempt is still being
 * graded, asks again every `delayMs` for at most `maxWaitMs`. The attempt id is
 * the same, so the answer that finally comes is the stored grade and costs no
 * second grading. Any other error is thrown at once.
 */
export async function runWhileGrading<T>(
  run: () => Promise<T>,
  options: {
    delayMs?: number;
    maxWaitMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<T> {
  const delayMs = options.delayMs ?? 3000;
  const maxWaitMs = options.maxWaitMs ?? 90_000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let waited = 0;
  for (;;) {
    try {
      return await run();
    } catch (error) {
      if (!isAttemptInProgress(error) || waited + delayMs > maxWaitMs) throw error;
      await sleep(delayMs);
      waited += delayMs;
    }
  }
}
