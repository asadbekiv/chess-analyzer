/**
 * Estimates the rating a player performed at in one game from their accuracy.
 *
 * A single game's accuracy says little by itself: beginners have clean games
 * and masters have messy ones. So the estimate starts from the player's own
 * rating and moves by how the game compares with normal play at that level,
 * measured on 268 rated Chess.com games with this site's engine settings.
 */

/** Average accuracy by rating: BASE at a rating of zero, plus SLOPE per point. */
const BASE = 81.7;
const SLOPE = 0.004;
/** How much accuracy varies from game to game at the same level. */
const SPREAD = 5.5;
/** Rating points for a game one SPREAD better or worse than normal. */
const SWING = 300;
/** Stands in for the rating when it isn't known: the middle of Chess.com's range. */
const TYPICAL_RATING = 1200;
/** Fewer moves than this by one player say nothing about how well they played. */
const MIN_MOVES = 10;

export function gameRating(accuracy: number, moves: number, rating?: number): number | undefined {
  if (moves < MIN_MOVES) return undefined;
  const level = rating ?? TYPICAL_RATING;
  const form = (accuracy - (BASE + SLOPE * level)) / SPREAD;
  const estimate = level + SWING * Math.max(-2, Math.min(2, form));
  return Math.max(100, Math.min(3200, Math.round(estimate / 50) * 50));
}
