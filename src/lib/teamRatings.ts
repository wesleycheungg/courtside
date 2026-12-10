/**
 * Offensive, defensive and net rating, and pace.
 *
 * ESPN publishes none of these — not on the team endpoint, not on the by-team
 * stats table, not anywhere. What it does publish is each team's season totals
 * alongside the same totals for its opponents, and those are enough to derive
 * all four. Deriving them is the honest option: the alternative was to show
 * the Stats tab without the four measures the design leads with, or to label
 * something else as a rating.
 *
 * Everything here is pure arithmetic over totals. Nothing rounds — ranking
 * happens on these values, and rounding first would manufacture ties between
 * teams that are not level.
 */

/** The season totals one side of the ball produced. */
export interface SideTotals {
  points: number;
  fieldGoalsAttempted: number;
  freeThrowsAttempted: number;
  offensiveRebounds: number;
  turnovers: number;
}

export interface TeamRatings {
  /** Points scored per 100 possessions. */
  offensive: number;
  /** Points conceded per 100 possessions. Lower is better. */
  defensive: number;
  /** `offensive - defensive`. */
  net: number;
  /** Possessions per game. */
  pace: number;
}

/**
 * A trip to the line is not a possession; it is the tail of one. 0.44 is the
 * long-standing estimate of how much of a possession the average free throw
 * attempt represents, once and-ones and technicals are accounted for.
 */
export const FREE_THROW_POSSESSION_WEIGHT = 0.44;

/** One side's possessions: every shot, minus the ones rebounded back. */
export function estimatePossessions(totals: SideTotals): number {
  return (
    totals.fieldGoalsAttempted +
    FREE_THROW_POSSESSION_WEIGHT * totals.freeThrowsAttempted -
    totals.offensiveRebounds +
    totals.turnovers
  );
}

/**
 * One possession count for both sides, averaged.
 *
 * Basketball alternates possessions, so the two sides' counts should agree —
 * but the estimate is an estimate, and over a season they drift apart by a
 * percent or so. Averaging matters more than it sounds: rating the offence
 * against the team's own count and the defence against the opponents' reads
 * Boston's net as 7.4 when they actually outscored opponents by 8.8 per 100.
 * The whole of that gap is the choice of denominator. Sharing one estimate
 * makes `net` exactly the point differential per 100 possessions, which is
 * what a reader takes it to mean.
 */
export function sharedPossessions(team: SideTotals, opponent: SideTotals): number {
  return (estimatePossessions(team) + estimatePossessions(opponent)) / 2;
}

/**
 * All four ratings, or null for a team with nothing to rate.
 *
 * Null rather than zero, for the same reason a player with no games played
 * dashes rather than reading 0.0: a team that has not played does not have a
 * bad offence, it has no offence yet.
 *
 * Pace treats every game as 48 minutes, so an overtime game understates it
 * very slightly. That is consistent with every other per-game figure on the
 * page, including ESPN's own, and the error is well under a possession.
 */
export function calculateTeamRatings(
  team: SideTotals,
  opponent: SideTotals,
  gamesPlayed: number,
): TeamRatings | null {
  if (gamesPlayed <= 0) return null;

  const possessions = sharedPossessions(team, opponent);
  if (possessions <= 0) return null;

  const offensive = (100 * team.points) / possessions;
  const defensive = (100 * opponent.points) / possessions;

  return {
    offensive,
    defensive,
    net: offensive - defensive,
    pace: possessions / gamesPlayed,
  };
}
