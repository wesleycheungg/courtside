/**
 * The mock provider's team-page methods.
 *
 * Boston is the team the design draws, so its fixtures are asserted against
 * the design's own numbers. Every other team gets a real header and empty
 * tabs, which is the decision this milestone made rather than an oversight —
 * so that is asserted too.
 */

import { describe, expect, it } from 'vitest';
import { createMockProvider } from './mockProvider';
import { fixedClock } from '../clock';
import { calculateStreak, toFormResults } from '../../lib/teamForm';
import { pickTeamLeaders } from '../roster';
import {
  injurySchema,
  newsItemSchema,
  parseOrThrow,
  teamScheduleEntrySchema,
  teamSchema,
  teamStatLineSchema,
} from '../schemas';

const clock = fixedClock(Date.parse('2026-12-10T18:00:00.000Z'));
const provider = createMockProvider({ clock });

describe('MockProvider.getTeam', () => {
  it('describes Boston as the design header does', async () => {
    const team = await provider.getTeam('bos');

    expect(team).toMatchObject({
      id: 'bos',
      name: 'Celtics',
      displayName: 'Boston Celtics',
      abbreviation: 'BOS',
      record: '5-2',
      conference: 'east',
      conferenceRank: 2,
    });
  });

  it('satisfies the domain schema', async () => {
    const team = await provider.getTeam('bos');
    expect(() => parseOrThrow(teamSchema, team, 'team')).not.toThrow();
  });

  it('gives every team in the league a real header', async () => {
    // The decision: 29 teams have no hand-written season, but their record,
    // rank and conference are the genuine ones off the standings fixture.
    const lakers = await provider.getTeam('lal');

    expect(lakers.conference).toBe('west');
    expect(lakers.conferenceRank).toBeGreaterThan(0);
    expect(lakers.record).toMatch(/^\d+-\d+$/);
  });

  it('throws on a team that does not exist, rather than rendering a blank', async () => {
    await expect(provider.getTeam('nope')).rejects.toThrow(/Unknown team/);
  });
});

describe('MockProvider.getTeamSchedule', () => {
  it('produces entries that satisfy the domain schema', async () => {
    const schedule = await provider.getTeamSchedule('bos');

    expect(schedule.length).toBeGreaterThan(0);
    for (const entry of schedule) {
      expect(() =>
        parseOrThrow(teamScheduleEntrySchema, entry, entry.gameId),
      ).not.toThrow();
    }
  });

  /**
   * The fixture has to agree with the standings fixture beside it, because
   * the header reads one and the Form panel reads the other. Five wins and
   * two losses is what the design's "5-2" chip claims.
   */
  it('plays out to the 5-2 record the header shows', async () => {
    const results = toFormResults(await provider.getTeamSchedule('bos'));
    const wins = results.filter((result) => result.result === 'win');

    expect(results).toHaveLength(7);
    expect(wins).toHaveLength(5);
  });

  it('ends on the W2 the design chip shows', async () => {
    expect(calculateStreak(await provider.getTeamSchedule('bos'))).toBe('W2');
  });

  it('carries the five results the Form panel draws, newest first', async () => {
    const results = toFormResults(await provider.getTeamSchedule('bos'));

    expect(
      results
        .slice(0, 5)
        .map(
          (r) =>
            `${r.result === 'win' ? 'W' : 'L'} ${r.opponent.abbreviation} ${r.teamScore}-${r.opponentScore} ${r.margin}`,
        ),
    ).toEqual([
      'W MIL 121-108 13',
      'W ORL 115-99 16',
      'L CLE 104-112 -8',
      'W CHI 110-102 8',
      'W MIA 118-101 17',
    ]);
  });

  it('is home for Milwaukee and away at Cleveland, as the design reads', async () => {
    const results = toFormResults(await provider.getTeamSchedule('bos'));
    const byOpponent = new Map(results.map((r) => [r.opponent.abbreviation, r]));

    expect(byOpponent.get('MIL')?.isHome).toBe(true);
    expect(byOpponent.get('CLE')?.isHome).toBe(false);
    expect(byOpponent.get('CHI')?.isHome).toBe(false);
  });

  it('has games still to come, dated from the injected clock', async () => {
    const schedule = await provider.getTeamSchedule('bos');
    const upcoming = schedule.filter((entry) => entry.state.status === 'scheduled');

    expect(upcoming.length).toBeGreaterThan(0);
    for (const entry of upcoming) {
      expect(Date.parse(entry.startsAt)).toBeGreaterThan(clock.now());
      expect(entry.teamScore).toBeUndefined();
    }
  });

  it('gives a team with no written season an empty schedule, not an error', async () => {
    await expect(provider.getTeamSchedule('lal')).resolves.toEqual([]);
  });
});

describe('MockProvider.getTeamStats', () => {
  it('produces seven ranked rows for Boston', async () => {
    const stats = await provider.getTeamStats('bos');

    expect(stats).toHaveLength(7);
    for (const stat of stats) {
      expect(() => parseOrThrow(teamStatLineSchema, stat, stat.label)).not.toThrow();
      expect(stat.outOf).toBe(30);
    }
  });

  it('is empty for a team with no stats written', async () => {
    await expect(provider.getTeamStats('lal')).resolves.toEqual([]);
  });
});

describe('MockProvider.getTeamInjuries', () => {
  it('shows the injury the design draws', async () => {
    const injuries = await provider.getTeamInjuries('bos');
    const holiday = injuries.find((injury) => injury.playerName === 'Jrue Holiday');

    expect(holiday).toMatchObject({
      injury: 'Ankle',
      note: 'Game-time decision',
      status: 'questionable',
      statusLabel: 'Questionable',
    });
  });

  it('covers all three statuses the badge has to render', async () => {
    // ESPN has only ever sent "Out", so the mock is where Questionable and
    // Probable actually get exercised.
    const injuries = await provider.getTeamInjuries('bos');

    expect(new Set(injuries.map((injury) => injury.status))).toEqual(
      new Set(['questionable', 'out', 'probable']),
    );
  });

  it('produces rows that satisfy the domain schema', async () => {
    for (const injury of await provider.getTeamInjuries('bos')) {
      expect(() => parseOrThrow(injurySchema, injury, injury.playerName)).not.toThrow();
    }
  });

  it('is empty for a team with nobody injured', async () => {
    await expect(provider.getTeamInjuries('lal')).resolves.toEqual([]);
  });
});

describe('MockProvider.getTeamNews', () => {
  it('dates articles from the injected clock, so they never go stale', async () => {
    const news = await provider.getTeamNews('bos');

    expect(news.length).toBeGreaterThan(0);
    for (const item of news) {
      expect(() => parseOrThrow(newsItemSchema, item, item.headline)).not.toThrow();
      expect(Date.parse(item.publishedAt)).toBeLessThan(clock.now());
    }

    // Three hours before the clock, whenever the clock happens to be.
    expect(news[0]?.publishedAt).toBe('2026-12-10T15:00:00.000Z');
  });

  it('is empty for a team with no news written', async () => {
    await expect(provider.getTeamNews('lal')).resolves.toEqual([]);
  });
});

describe('pickTeamLeaders over the mock roster', () => {
  it('names the three leaders the design shows', async () => {
    const leaders = pickTeamLeaders(await provider.getTeamRoster('bos'));

    expect(leaders).toEqual([
      { stat: 'points', playerId: 'tatum', name: 'Jayson Tatum', value: 27.4 },
      {
        stat: 'rebounds',
        playerId: 'bos-porzingis',
        name: 'Kristaps Porziņģis',
        value: 8.9,
      },
      { stat: 'assists', playerId: 'bos-white', name: 'Derrick White', value: 5.4 },
    ]);
  });

  it('links the points leader to a player page that exists', async () => {
    const leaders = pickTeamLeaders(await provider.getTeamRoster('bos'));
    const points = leaders.find((leader) => leader.stat === 'points');

    await expect(provider.getPlayer(points?.playerId ?? '')).resolves.toMatchObject({
      name: 'Jayson Tatum',
    });
  });
});
