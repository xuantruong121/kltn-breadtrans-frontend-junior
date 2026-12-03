/**
 * Whether asking for a new access token was refused: the refresh cookie is
 * missing, expired or revoked, so the session is over. A network fault or a
 * server error says nothing about the session, and the learner stays signed in.
 * Pure.
 */
export function sessionOver(error: unknown): boolean {
  return (error as { response?: { status?: number } } | null | undefined)?.response?.status === 401;
}
