/**
 * ESPN by-team stats -> TeamStatLine[].
 *
 * Four of the seven rows the Stats tab shows do not exist upstream at all:
 * ESPN publishes no offensive, defensive or net rating and no pace. Nor does
 * it publish a league rank — its `ranks` array is division ranks, 1-5. Both
 * gaps close for the same reason: this endpoint returns the whole league in
 * one response, so the ratings can be computed per team and then ranked
 * against each other.
 *
 * The reading is the delicate part. Stat names live only at the top level and
 * join to each team's values by position, and the `general` list contains
 * `avgRebounds` twice, so a name->index map built by scanning for a name can
 * silently drop one of them.
 */

import type { TeamStatLine } from '../types';
import type { SideTotals, TeamRatings } from '../../lib/teamRatings';
import { calculateTeamRatings } from '../../lib/teamRatings';
import { type RankDirection, rankBy } from '../../lib/statRank';
import type { EspnByTeamEntry, EspnByTeamStats } from './espnSchemas';

/** The team's own figures; `"900"` is the same stats for its opponents. */
const TEAM_SPLIT = '0';
const OPPONENT_SPLIT = '900';

/**
 * Stat names, by category, from the top level of the payload.
 *
 * A category appears several times up there — once carrying `names` and once
 * not — so only the entry that actually has them is kept.
 */
export function namesByCategory(payload: EspnByTeamStats): Map<string, string[]> {
  const names = new Map<string, string[]>();

  for (const category of payload.categories) {
    if (category.names && !names.has(category.name)) {
      names.set(category.name, category.names);
    }
  }

  return names;
}

/**
 * One stat for one team, from one split.
 *
 * Reads the *first* index carrying the name. `general` lists `avgRebounds` at
 * both index 1 and index 2 with the same value, so which one is taken does
 * not matter — but that is a fact about today's payload, not a guarantee, so
 * a test asserts the duplicates agree rather than this code assuming it.
 */
export function readStat(
  entry: EspnByTeamEntry,
  names: Map<string, string[]>,
  category: string,
  splitId: string,
  stat: string,
): number | undefined {
  const index = names.get(category)?.indexOf(stat) ?? -1;
  if (index === -1) return undefined;

  const split = entry.categories.find(
    (candidate) => candidate.name === category && candidate.splitId === splitId,
  );

  return split?.values?.[index];
}

/** Everything one team contributes to the league field. */
export interface LeagueTeamStats {
  teamId: string;
  ratings: TeamRatings;
  threePointPercent: number;
  reboundsPerGame: number;
  turnoversPerGame: number;
}

function sideTotals(
  entry: EspnByTeamEntry,
  names: Map<string, string[]>,
  splitId: string,
): SideTotals | undefined {
  const read = (category: string, stat: string) =>
    readStat(entry, names, category, splitId, stat);

  const points = read('offensive', 'points');
  const fieldGoalsAttempted = read('offensive', 'fieldGoalsAttempted');
  const freeThrowsAttempted = read('offensive', 'freeThrowsAttempted');
  const offensiveRebounds = read('offensive', 'offensiveRebounds');
  const turnovers = read('offensive', 'turnovers');

  if (
    points === undefined ||
    fieldGoalsAttempted === undefined ||
    freeThrowsAttempted === undefined ||
    offensiveRebounds === undefined ||
    turnovers === undefined
  ) {
    return undefined;
  }

  return {
    points,
    fieldGoalsAttempted,
    freeThrowsAttempted,
    offensiveRebounds,
    turnovers,
  };
}

/**
 * Every team that can be rated, which is the field a rank is taken against.
 *
 * A team missing any part of the calculation is left out entirely rather than
 * carried with a hole: `rankBy` refuses a value it cannot rank, and a team
 * that has not played has no offence yet rather than the worst one.
 */
export function readLeagueStats(payload: EspnByTeamStats): LeagueTeamStats[] {
  const names = namesByCategory(payload);

  return payload.teams.flatMap((entry) => {
    const team = sideTotals(entry, names, TEAM_SPLIT);
    const opponent = sideTotals(entry, names, OPPONENT_SPLIT);
    const gamesPlayed = readStat(entry, names, 'general', TEAM_SPLIT, 'gamesPlayed');
    const threePointPercent = readStat(
      entry,
      names,
      'offensive',
      TEAM_SPLIT,
      'threePointFieldGoalPct',
    );
    const reboundsPerGame = readStat(entry, names, 'general', TEAM_SPLIT, 'avgRebounds');
    const turnoversPerGame = readStat(
      entry,
      names,
      'offensive',
      TEAM_SPLIT,
      'avgTurnovers',
    );

    if (
      !team ||
      !opponent ||
      gamesPlayed === undefined ||
      threePointPercent === undefined ||
      reboundsPerGame === undefined ||
      turnoversPerGame === undefined
    ) {
      return [];
    }

    const ratings = calculateTeamRatings(team, opponent, gamesPlayed);
    if (!ratings) return [];

    return [
      {
        teamId: entry.team.id,
        ratings,
        threePointPercent,
        reboundsPerGame,
        turnoversPerGame,
      },
    ];
  });
}

const oneDecimal = (value: number) => value.toFixed(1);

interface StatSpec {
  label: string;
  direction: RankDirection;
  of: (stats: LeagueTeamStats) => number;
  format: (value: number) => string;
}

/**
 * The seven rows, in the order the tab shows them.
 *
 * `direction` is only about which end earns rank 1. For pace that reads as
 * "fastest in the league" rather than "best" — pace is a style, not a
 * virtue — but the bar has to fill from one end, and the brief puts every
 * measure except defensive rating and turnovers the same way round.
 */
export const TEAM_STAT_SPECS: StatSpec[] = [
  {
    label: 'Offensive rating',
    direction: 'higher',
    of: (stats) => stats.ratings.offensive,
    format: oneDecimal,
  },
  {
    label: 'Defensive rating',
    direction: 'lower',
    of: (stats) => stats.ratings.defensive,
    format: oneDecimal,
  },
  {
    label: 'Net rating',
    direction: 'higher',
    of: (stats) => stats.ratings.net,
    // Signed, because a net rating's whole meaning is which side of zero it
    // falls, and "8.8" alone does not say.
    format: (value) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`,
  },
  {
    label: '3PT%',
    direction: 'higher',
    of: (stats) => stats.threePointPercent,
    format: (value) => `${value.toFixed(1)}%`,
  },
  {
    label: 'Rebounds',
    direction: 'higher',
    of: (stats) => stats.reboundsPerGame,
    format: oneDecimal,
  },
  {
    label: 'Pace',
    direction: 'higher',
    of: (stats) => stats.ratings.pace,
    format: oneDecimal,
  },
  {
    label: 'Turnovers',
    direction: 'lower',
    of: (stats) => stats.turnoversPerGame,
    format: oneDecimal,
  },
];

/**
 * The seven rows for one team, each ranked against every other team that
 * could be rated.
 *
 * Empty when the team is not in the field — before a team has played, there
 * is nothing to rank and nothing honest to show.
 */
export function normalizeEspnTeamStats(
  payload: EspnByTeamStats,
  teamId: string,
): TeamStatLine[] {
  const league = readLeagueStats(payload);
  const index = league.findIndex((stats) => stats.teamId === teamId);
  if (index === -1) return [];

  return TEAM_STAT_SPECS.map((spec) => {
    const values = league.map(spec.of);
    const ranks = rankBy(values, spec.direction);

    return {
      label: spec.label,
      // Unrounded into the rank, formatted only for display, so two teams a
      // thousandth apart stay a rank apart.
      value: spec.format(values[index] ?? 0),
      rank: ranks[index] ?? league.length,
      outOf: league.length,
    };
  });
}
