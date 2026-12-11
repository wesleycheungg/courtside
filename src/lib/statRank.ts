/**
 * League ranking, and the bar that shows it.
 *
 * ESPN's by-team stats carry a `ranks` array, and it is not this: those are
 * division ranks, 1-5. A league rank has to be computed, which the by-team
 * endpoint makes possible by returning all 30 teams in one response.
 *
 * Direction lives here rather than in the domain type because it stops at the
 * rank. Once a defensive rating has been ranked ascending, "4th" means the
 * same good thing as "4th" in points scored, and nothing downstream needs to
 * remember which way round the stat ran.
 */

/** Whether a bigger number is a better one. */
export type RankDirection = 'higher' | 'lower';

/**
 * Ranks values 1..n, returned in the order they arrived so the caller's
 * parallel list of teams still lines up.
 *
 * Ties share a rank and consume the ones behind them — 1, 2, 2, 4 — which is
 * how a league table reads. Pass unrounded values: two teams a thousandth
 * apart are a rank apart, and rounding first would invent a tie.
 */
export function rankBy(values: number[], direction: RankDirection): number[] {
  // Loudly, because the quiet version is worse than useless: NaN is not found
  // in the sorted copy, which reads as rank 0, which fills the bar completely
  // and presents a broken number as the best in the league. A team with no
  // games has no rating and belongs out of the field entirely, not in it with
  // a hole where its value should be.
  const broken = values.findIndex((value) => !Number.isFinite(value));
  if (broken !== -1) {
    throw new Error(`Cannot rank a non-finite value at index ${broken}`);
  }

  const ordered = [...values].sort((a, b) => (direction === 'higher' ? b - a : a - b));

  return values.map((value) => ordered.indexOf(value) + 1);
}

/**
 * How full the bar is for a given rank: 1 for the best in the league, a
 * sliver for the worst.
 *
 * Never zero. An empty bar reads as "no data", which is a different claim
 * from "last in the league" — a team that is 30th in pace still has a pace.
 */
export function rankFill(rank: number, total: number): number {
  if (total <= 0) return 0;

  const clamped = Math.min(Math.max(rank, 1), total);
  return (total - clamped + 1) / total;
}
