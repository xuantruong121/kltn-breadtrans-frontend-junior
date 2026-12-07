/** Where each daily-quest button opens, from GET /learning-path/quest-targets (null: no fitting open exercise, open the skill's list). */
export type QuestTargets = Record<
  string,
  { route: string; title?: string; skill?: string } | null | undefined
>;
