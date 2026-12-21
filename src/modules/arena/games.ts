/** The Arena's games, picked in the sidebar and kept in ?game=… */
export type ArenaGame = "duel" | "blaster" | "dungeon" | "mystery";

/**
 * Reads ?game=… ; anything else opens the duel. The detective game is shut in
 * production until the owner opens it: `storyOpen === false` (the server's
 * answer) sends its link to the duel; unknown yet counts as open, the server
 * refuses what is shut anyway.
 */
export function arenaGameFrom(value: string | null, storyOpen?: boolean): ArenaGame {
  if (value === "mystery") return storyOpen === false ? "duel" : "mystery";
  return value === "blaster" || value === "dungeon" ? value : "duel";
}
