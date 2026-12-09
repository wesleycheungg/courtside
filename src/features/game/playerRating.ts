/**
 * The 1–10 player rating shown in the box score.
 *
 * Two steps, deliberately separated so each is explainable to a user:
 *
 *   1. Game Score — Hollinger's single-number summary of a stat line. It is a
 *      volume measure: more minutes means more of everything.
 *   2. Mapping that onto 1–10, judged against the minutes played. A quiet ten
 *      minutes off the bench and a quiet thirty-four as a starter should both
 *      read as ordinary, and they only do if the yardstick scales with time on
 *      the floor. Minutes are therefore a real term in the rating, not a
 *      tiebreak dressed up as one.
 *
 * Everything here is pure and takes no clock, so the whole thing is covered by
 * table-driven unit tests.
 */

import type { BoxScore, PlayerStatLine } from '../../data/types';

/** The stat line fields the rating reads — nothing about identity or team. */
export type RatingStats = Pick<
  PlayerStatLine,
  | 'minutes'
  | 'points'
  | 'rebounds'
  | 'assists'
  | 'fieldGoalsMade'
  | 'fieldGoalsAttempted'
  | 'freeThrowsMade'
  | 'freeThrowsAttempted'
  | 'steals'
  | 'blocks'
  | 'turnovers'
>;

export const MIN_RATING = 1;
export const MAX_RATING = 10;

/**
 * Below this many minutes a rating is not reported at all. Game Score over two
 * minutes is noise — one lucky three would read as a 9.8 in the first quarter —
 * and a number we do not trust is worse than a dash.
 */
export const RATING_MINUTES_FLOOR = 5;

/** Where a surplus of exactly zero lands: an ordinary rotation night. */
const AVERAGE_RATING = 6.5;

/**
 * Game Score a league-average player produces per minute. Calibrated against a
 * 25-minute, 12-point, 4-rebound, 2.5-assist line on 4-of-10 shooting, which
 * scores 9.9 — almost exactly 0.4 a minute.
 */
const LEAGUE_RATE = 0.4;

/**
 * Game Score surplus per logistic unit. Lower makes the scale harsher and the
 * nines rarer; this value puts a strong starter's night at 8.5 and a 40-point
 * triple-double at 9.6.
 */
const SPREAD = 8.8;

const SPAN = MAX_RATING - MIN_RATING;

function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function logit(p: number): number {
  return Math.log(p / (1 - p));
}

/** Shifts the curve so surplus 0 reads AVERAGE_RATING rather than mid-scale. */
const CENTER = logit((AVERAGE_RATING - MIN_RATING) / SPAN);

/**
 * Hollinger's Game Score.
 *
 * Two deliberate departures from the published formula, both because the stat
 * is not in our domain type and inventing it would be worse than dropping it:
 * total rebounds are weighted at 0.5 rather than split 0.7 offensive / 0.3
 * defensive, and there is no personal-fouls term.
 */
export function gameScore(stats: RatingStats): number {
  return (
    stats.points +
    0.4 * stats.fieldGoalsMade -
    0.7 * stats.fieldGoalsAttempted -
    0.4 * (stats.freeThrowsAttempted - stats.freeThrowsMade) +
    0.5 * stats.rebounds +
    0.7 * stats.assists +
    stats.steals +
    0.7 * stats.blocks -
    stats.turnovers
  );
}

/**
 * The rating as a 1.0–10.0 number, to one decimal place.
 *
 * The logistic is what makes the scale smooth and total: it cannot leave
 * (1, 10) however absurd the stat line, so there is no clamping artefact at
 * either end — a 70-point game reads 10.0 because the curve has flattened
 * there, not because a `Math.min` caught it.
 *
 * Pure, and defined for every stat line including a zero one. Whether a rating
 * should be *shown* is a separate question — see `RATING_MINUTES_FLOOR`.
 */
export function calculatePlayerRating(stats: RatingStats): number {
  const expected = LEAGUE_RATE * stats.minutes;
  const surplus = gameScore(stats) - expected;
  const rating = MIN_RATING + SPAN * logistic(surplus / SPREAD + CENTER);

  return Math.round(rating * 10) / 10;
}

/** Whether this player was on the floor long enough to rate. */
export function isRated(stats: Pick<RatingStats, 'minutes'>): boolean {
  return stats.minutes >= RATING_MINUTES_FLOOR;
}

export type RatingTone = 'below' | 'par' | 'best';

/**
 * How the badge reads. `best` is not a band of the scale — it is a fact about
 * the game, so it has to be passed in rather than derived from the number.
 */
export function ratingTone(rating: number, isPlayerOfTheGame: boolean): RatingTone {
  if (isPlayerOfTheGame) return 'best';
  return rating < 6 ? 'below' : 'par';
}

/**
 * The best rating in the game, across both teams — the box score shows one side
 * at a time, but "Player of the Game" would be a lie if it meant "of this
 * team". Returns the player's id, or undefined when nobody has played enough
 * minutes to rate.
 *
 * Ties break on the unrounded rating, then points, then id, so the same box
 * score always names the same player.
 */
export function pickPlayerOfTheGame(boxScore: BoxScore): string | undefined {
  const eligible = [...boxScore.away, ...boxScore.home].filter(isRated);

  let best: { line: PlayerStatLine; score: number } | undefined;

  for (const line of eligible) {
    const score = gameScore(line) - LEAGUE_RATE * line.minutes;
    if (
      !best ||
      score > best.score ||
      (score === best.score &&
        (line.points > best.line.points ||
          (line.points === best.line.points && line.playerId < best.line.playerId)))
    ) {
      best = { line, score };
    }
  }

  return best?.line.playerId;
}
