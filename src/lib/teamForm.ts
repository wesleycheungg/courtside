/**
 * Form, streak and margin — what the team page derives from a schedule.
 *
 * Everything here takes a schedule already oriented to one team, so nothing
 * has to ask which side we are, and everything is pure: no clock, no provider,
 * no league lookup. The same three functions feed the Form panel, the season
 * trend chart and the header's streak chip, so those three can never tell the
 * reader different stories about the same run of games.
 */

import type { TeamRef, TeamScheduleEntry } from '../data/types';

export type GameResult = 'win' | 'loss';

/** A played game, from the team's point of view. */
export interface FormResult {
  gameId: string;
  startsAt: string;
  isHome: boolean;
  opponent: TeamRef;
  result: GameResult;
  teamScore: number;
  opponentScore: number;
  /** Signed from the team's point of view: positive is a win. */
  margin: number;
}

/**
 * Signed point margin from the team's point of view.
 *
 * Trivial, and exported anyway: it is the single definition of which way round
 * the subtraction goes, and the chart, the form row and the streak all read it
 * rather than each deciding for themselves.
 */
export function margin(teamScore: number, opponentScore: number): number {
  return teamScore - opponentScore;
}

/**
 * The played games, newest first.
 *
 * Three kinds of entry are deliberately not results:
 *
 *   - **Not yet played.** No score to read.
 *   - **Still being played.** A live game has a score but not an outcome.
 *     Counting one would let a streak flip back and forth during the fourth
 *     quarter, and the header would disagree with itself between polls.
 *   - **Finished level.** Basketball cannot tie, so a final 0-0 is a postponed
 *     game the source has not relabelled. Calling it a loss would invent a
 *     defeat; `GameResult` stays honest by excluding it.
 *
 * Sorted rather than reversed, so an unordered source cannot quietly produce a
 * backwards season.
 */
export function toFormResults(schedule: TeamScheduleEntry[]): FormResult[] {
  return schedule
    .filter((entry) => entry.state.status === 'final')
    .flatMap((entry) => {
      const { teamScore, opponentScore } = entry;
      if (teamScore === undefined || opponentScore === undefined) return [];

      const difference = margin(teamScore, opponentScore);
      if (difference === 0) return [];

      return [
        {
          gameId: entry.gameId,
          startsAt: entry.startsAt,
          isHome: entry.isHome,
          opponent: entry.opponent,
          result: difference > 0 ? ('win' as const) : ('loss' as const),
          teamScore,
          opponentScore,
          margin: difference,
        },
      ];
    })
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

/**
 * The current streak as the design writes it — `W4`, `L2` — or null when the
 * team has not played.
 *
 * Takes the schedule rather than the results so it cannot be handed a
 * backwards list and silently report the run the team was on in October.
 */
export function calculateStreak(schedule: TeamScheduleEntry[]): string | null {
  const results = toFormResults(schedule);
  const latest = results[0];
  if (!latest) return null;

  let count = 0;
  for (const game of results) {
    if (game.result !== latest.result) break;
    count += 1;
  }

  return `${latest.result === 'win' ? 'W' : 'L'}${count}`;
}
