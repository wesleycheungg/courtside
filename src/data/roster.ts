import type { RosterEntry, TeamLeader } from './types';

/**
 * Best scorers first.
 *
 * Shared by the ESPN normalizer and the mock so a roster reads the same
 * whichever provider produced it, and so fixtures do not have to be stored
 * pre-sorted. A player with no games yet has no average to rank on, so they
 * sort last rather than alongside a genuine 0.0 scorer. Name breaks ties, which
 * keeps the order stable for a snapshot or a screenshot.
 */
export function sortRoster(entries: RosterEntry[]): RosterEntry[] {
  return [...entries].sort((a, b) => {
    const aPoints = a.seasonAverages?.points;
    const bPoints = b.seasonAverages?.points;

    if (aPoints === undefined || bPoints === undefined) {
      if (aPoints !== bPoints) return aPoints === undefined ? 1 : -1;
    } else if (aPoints !== bPoints) {
      return bPoints - aPoints;
    }

    return a.name.localeCompare(b.name);
  });
}

/** Which season average each leader card reads. */
const LEADER_STATS = [
  { stat: 'points', of: 'points' },
  { stat: 'rebounds', of: 'rebounds' },
  { stat: 'assists', of: 'assists' },
] as const;

/**
 * The points, rebounds and assists leaders, for the Overview cards.
 *
 * Derived from the roster rather than fetched: the roster already carries
 * every player's season averages, so a separate leaders endpoint would be a
 * second source that could disagree with the Roster tab one swipe away.
 *
 * A player with no games played cannot lead anything — they have no average,
 * and treating that as 0.0 would let a team with nine injured players be led
 * by someone who has not played. Ties break on name, so the same roster
 * always names the same leader.
 */
export function pickTeamLeaders(entries: RosterEntry[]): TeamLeader[] {
  return LEADER_STATS.flatMap(({ stat, of }) => {
    let best: { entry: RosterEntry; value: number } | undefined;

    for (const entry of entries) {
      const value = entry.seasonAverages?.[of];
      if (value === undefined) continue;

      if (
        !best ||
        value > best.value ||
        (value === best.value && entry.name.localeCompare(best.entry.name) < 0)
      ) {
        best = { entry, value };
      }
    }

    if (!best) return [];

    return [
      { stat, playerId: best.entry.playerId, name: best.entry.name, value: best.value },
    ];
  });
}
