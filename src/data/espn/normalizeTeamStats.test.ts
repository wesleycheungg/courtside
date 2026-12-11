/**
 * The by-team stats normalizer, against the response ESPN actually sent on
 * 2026-12-10 — all 30 teams, which is the whole point of the fixture.
 *
 * This is R14: nothing here is published upstream, so a wrong number would
 * not look broken, it would look authoritative.
 */

import { describe, expect, it } from 'vitest';
import byTeamFixture from './fixtures/team-stats-byteam-2026-12-10.json';
import { espnByTeamStatsSchema } from './espnSchemas';
import {
  TEAM_STAT_SPECS,
  namesByCategory,
  normalizeEspnTeamStats,
  readLeagueStats,
  readStat,
} from './normalizeTeamStats';
import { parseOrThrow } from '../schemas';
import { teamStatLineSchema } from '../schemas';

const payload = parseOrThrow(espnByTeamStatsSchema, byTeamFixture, 'byteam');
const BOSTON = '2';

describe('espnByTeamStatsSchema', () => {
  it('still parses the captured response', () => {
    expect(payload.teams).toHaveLength(30);
  });
});

describe('namesByCategory', () => {
  const names = namesByCategory(payload);

  it('finds the list for every category the ratings read', () => {
    expect(names.get('general')).toBeDefined();
    expect(names.get('offensive')).toBeDefined();
  });

  /**
   * The hazard this whole module is shaped around. `general` lists
   * `avgRebounds` at two separate indices, so reading by name has to pick
   * one. It is safe only while both carry the same number — assert that
   * rather than assume it, so the day they diverge this fails instead of
   * quietly reporting whichever came first.
   */
  it('still carries avgRebounds twice, with both copies agreeing', () => {
    const general = names.get('general') ?? [];
    const indices = general.flatMap((name, i) => (name === 'avgRebounds' ? [i] : []));

    expect(indices.length).toBeGreaterThan(1);

    for (const entry of payload.teams) {
      const split = entry.categories.find(
        (category) => category.name === 'general' && category.splitId === '0',
      );
      const values = indices.map((i) => split?.values?.[i]);

      expect(new Set(values).size, `${entry.team.abbreviation} ${String(values)}`).toBe(
        1,
      );
    }
  });
});

describe('readStat', () => {
  const names = namesByCategory(payload);
  const boston = payload.teams.find((entry) => entry.team.id === BOSTON);

  it('reads the team split', () => {
    expect(readStat(boston!, names, 'offensive', '0', 'points')).toBe(2671);
    expect(readStat(boston!, names, 'general', '0', 'gamesPlayed')).toBe(24);
  });

  it('reads the opponent split as a different set of numbers', () => {
    // Split "900" is what makes a defensive rating possible at all.
    expect(readStat(boston!, names, 'offensive', '900', 'points')).toBe(2465);
  });

  it('has nothing for a stat the payload does not carry', () => {
    expect(readStat(boston!, names, 'offensive', '0', 'madeUpStat')).toBeUndefined();
    expect(readStat(boston!, names, 'nonsense', '0', 'points')).toBeUndefined();
  });
});

describe('readLeagueStats', () => {
  const league = readLeagueStats(payload);

  it('rates every team in the league, so the field is the whole league', () => {
    expect(league).toHaveLength(30);
  });

  it('computes Boston ratings from the totals, matching the pinned arithmetic', () => {
    const boston = league.find((stats) => stats.teamId === BOSTON);

    expect(boston?.ratings.offensive).toBeCloseTo(113.44, 2);
    expect(boston?.ratings.defensive).toBeCloseTo(104.69, 2);
    expect(boston?.ratings.net).toBeCloseTo(8.75, 2);
    expect(boston?.ratings.pace).toBeCloseTo(98.1, 1);
  });

  /**
   * An independent check that the totals are being read off the right
   * indices: ESPN publishes its own per-game averages, and points divided by
   * games has to equal them. A positional join gone wrong would still produce
   * numbers, just not these.
   */
  it('reads totals that agree with ESPN own published averages', () => {
    const names = namesByCategory(payload);

    for (const entry of payload.teams) {
      const points = readStat(entry, names, 'offensive', '0', 'points');
      const games = readStat(entry, names, 'general', '0', 'gamesPlayed');
      const published = readStat(entry, names, 'offensive', '0', 'avgPoints');

      expect(points! / games!, entry.team.abbreviation).toBeCloseTo(published!, 1);
    }
  });

  it('keeps every rating inside the range basketball actually produces', () => {
    for (const stats of league) {
      expect(stats.ratings.offensive).toBeGreaterThan(90);
      expect(stats.ratings.offensive).toBeLessThan(130);
      expect(stats.ratings.defensive).toBeGreaterThan(90);
      expect(stats.ratings.defensive).toBeLessThan(130);
      expect(stats.ratings.pace).toBeGreaterThan(90);
      expect(stats.ratings.pace).toBeLessThan(110);
    }
  });

  it('leaves out a team with totals but no games played', () => {
    // The state of every team in October. The totals parse, so this gets
    // past the reading and is only caught by the rating itself declining to
    // divide by zero — a different branch from the team below with no stats
    // at all.
    const names = namesByCategory(payload);
    const gamesIndex = names.get('general')?.indexOf('gamesPlayed') ?? -1;
    expect(gamesIndex).toBeGreaterThanOrEqual(0);

    const unplayed = structuredClone(payload);
    const boston = unplayed.teams.find((entry) => entry.team.id === BOSTON);
    for (const category of boston?.categories ?? []) {
      if (category.name === 'general' && category.values) {
        category.values[gamesIndex] = 0;
      }
    }

    const league = readLeagueStats(unplayed);

    expect(league).toHaveLength(29);
    expect(league.some((stats) => stats.teamId === BOSTON)).toBe(false);
    // And the page shows nothing rather than a rank out of 29.
    expect(normalizeEspnTeamStats(unplayed, BOSTON)).toEqual([]);
  });

  it('leaves out a team it cannot rate rather than ranking it with a hole', () => {
    const missing = {
      ...payload,
      teams: [
        ...payload.teams,
        { team: { id: '9999', abbreviation: 'NEW' }, categories: [] },
      ],
    };

    const league = readLeagueStats(missing);

    expect(league).toHaveLength(30);
    expect(league.some((stats) => stats.teamId === '9999')).toBe(false);
  });
});

describe('normalizeEspnTeamStats', () => {
  const stats = normalizeEspnTeamStats(payload, BOSTON);

  it('produces the seven rows the tab shows', () => {
    expect(stats.map((stat) => stat.label)).toEqual([
      'Offensive rating',
      'Defensive rating',
      'Net rating',
      '3PT%',
      'Rebounds',
      'Pace',
      'Turnovers',
    ]);
  });

  it('produces rows that satisfy the domain schema', () => {
    for (const stat of stats) {
      expect(() => parseOrThrow(teamStatLineSchema, stat, stat.label)).not.toThrow();
    }
  });

  it('ranks against the whole league', () => {
    for (const stat of stats) {
      expect(stat.outOf).toBe(30);
      expect(stat.rank).toBeGreaterThanOrEqual(1);
      expect(stat.rank).toBeLessThanOrEqual(30);
    }
  });

  it('formats a net rating with its sign, because the side of zero is the point', () => {
    const net = stats.find((stat) => stat.label === 'Net rating');

    expect(net?.value).toMatch(/^[+−]\d+\.\d$/);
    // 8.7493 to one place, not 8.8: the 8.75 quoted elsewhere is the same
    // number shown to two.
    expect(net?.value).toBe('+8.7');
  });

  it('writes a percentage as one', () => {
    expect(stats.find((stat) => stat.label === '3PT%')?.value).toMatch(/^\d+\.\d%$/);
  });

  /**
   * The direction test that matters. Boston concede 104.7 per 100, which is
   * among the stingiest in the league — so their defensive rank must be near
   * the top, not near the bottom. Ranking it the same way round as the
   * offence would put them 27th off the identical number.
   */
  it('ranks a low defensive rating as good and a high one as bad', () => {
    const league = readLeagueStats(payload);
    const defensive = league.map((team) => team.ratings.defensive);
    const best = Math.min(...defensive);
    const worst = Math.max(...defensive);

    const bestTeam = league.find((team) => team.ratings.defensive === best)!;
    const worstTeam = league.find((team) => team.ratings.defensive === worst)!;

    const bestRank = normalizeEspnTeamStats(payload, bestTeam.teamId).find(
      (stat) => stat.label === 'Defensive rating',
    )?.rank;
    const worstRank = normalizeEspnTeamStats(payload, worstTeam.teamId).find(
      (stat) => stat.label === 'Defensive rating',
    )?.rank;

    expect(bestRank).toBe(1);
    expect(worstRank).toBe(30);
  });

  it('ranks fewest turnovers first, not most', () => {
    const league = readLeagueStats(payload);
    const fewest = Math.min(...league.map((team) => team.turnoversPerGame));
    const team = league.find((stats) => stats.turnoversPerGame === fewest)!;

    const rank = normalizeEspnTeamStats(payload, team.teamId).find(
      (stat) => stat.label === 'Turnovers',
    )?.rank;

    expect(rank).toBe(1);
  });

  it('ranks the best offence first', () => {
    const league = readLeagueStats(payload);
    const best = Math.max(...league.map((team) => team.ratings.offensive));
    const team = league.find((stats) => stats.ratings.offensive === best)!;

    const rank = normalizeEspnTeamStats(payload, team.teamId).find(
      (stat) => stat.label === 'Offensive rating',
    )?.rank;

    expect(rank).toBe(1);
  });

  it('gives every rank from 1 to 30 to exactly one team, with no gaps', () => {
    // Ratings are unrounded, so no two teams should tie and the whole range
    // should be used. A rounding slip upstream would show up here as a gap.
    const ranks = payload.teams
      .map(
        (entry) =>
          normalizeEspnTeamStats(payload, entry.team.id).find(
            (stat) => stat.label === 'Net rating',
          )?.rank,
      )
      .sort((a, b) => (a ?? 0) - (b ?? 0));

    expect(ranks).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it('has nothing to show for a team that is not in the field', () => {
    expect(normalizeEspnTeamStats(payload, '9999')).toEqual([]);
  });

  it('covers every spec with a direction', () => {
    expect(TEAM_STAT_SPECS.filter((spec) => spec.direction === 'lower')).toHaveLength(2);
  });
});
