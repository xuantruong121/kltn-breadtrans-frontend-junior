/**
 * Where the pet on the dashboard walks to next. Pure: no timers, no DOM, the
 * random source is passed in. Positions are an offset in px to the LEFT of the
 * pet's home corner (0 = home), so only a horizontal translate is animated.
 */

/** How fast the pet walks. */
export const ROAM_SPEED_PX_S = 60;
/** The farthest it goes from home, however wide the screen. */
export const ROAM_MAX_OFFSET_PX = 520;
/** A walk shorter than this is not worth seeing. */
export const ROAM_MIN_STEP_PX = 40;
/** The pause between two walks. */
export const ROAM_REST_MIN_MS = 6000;
export const ROAM_REST_MAX_MS = 14000;

/** The speech bubble (336 px) and the info panel (352 px) hang to the left of the pet; room for the wider. */
const BUBBLE_WIDTH_PX = 352;
/** Room to keep between the bubble and the screen edge. */
const SCREEN_MARGIN_PX = 8;
/** The pet's home sits this far from the right edge (lg corner). */
const HOME_RIGHT_PX = 32;

/** The farthest left the pet may go so that its bubble still fits on the screen. */
export function roamLimit(viewportWidth: number): number {
  const bubbleFits = viewportWidth - HOME_RIGHT_PX - BUBBLE_WIDTH_PX - SCREEN_MARGIN_PX;
  return Math.max(0, Math.min(viewportWidth * 0.55, ROAM_MAX_OFFSET_PX, bubbleFits));
}

export interface RoamStep {
  /** Where to walk to (px left of home). */
  offset: number;
  /** How long the walk takes. */
  durationMs: number;
  /** How long to stand there before the next walk. */
  restMs: number;
}

/** The next walk: a random spot in range, at least a visible step away from where the pet stands. */
export function nextRoamStep(random: () => number, viewportWidth: number, currentOffset: number): RoamStep {
  const limit = roamLimit(viewportWidth);
  if (limit <= 0) return { offset: 0, durationMs: 0, restMs: ROAM_REST_MAX_MS };
  let offset = random() * limit;
  if (Math.abs(offset - currentOffset) < ROAM_MIN_STEP_PX) {
    offset = currentOffset > limit / 2 ? currentOffset - ROAM_MIN_STEP_PX : currentOffset + ROAM_MIN_STEP_PX;
  }
  offset = Math.min(limit, Math.max(0, offset));
  return {
    offset,
    durationMs: Math.round((Math.abs(offset - currentOffset) / ROAM_SPEED_PX_S) * 1000),
    restMs: ROAM_REST_MIN_MS + random() * (ROAM_REST_MAX_MS - ROAM_REST_MIN_MS),
  };
}

/** On a phone the bubble covers the page, so it closes itself (owner 2026-12-05). */
export const BUBBLE_PHONE_CLOSE_MS = 10_000;
/**
 * Where the pet walks, a bubble stops the walk while it is open. One nobody
 * closes would freeze the pet for good, so it closes after a reading time.
 */
export const BUBBLE_STAGE_CLOSE_MS = 15_000;

/** When a bubble closes by itself, or null when it waits for the learner. */
export function bubbleCloseDelay({ wide, stage }: { wide: boolean; stage: boolean }): number | null {
  if (!wide) return BUBBLE_PHONE_CLOSE_MS;
  return stage ? BUBBLE_STAGE_CLOSE_MS : null;
}
