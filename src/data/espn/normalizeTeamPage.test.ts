/**
 * The team and schedule normalizers, against the responses ESPN actually
 * sent on 2026-12-10 rather than against hand-written stand-ins.
 */

import { describe, expect, it } from 'vitest';
import teamFixture from './fixtures/team-2-2026-12-10.json';
import scheduleFixture from './fixtures/team-schedule-2-2026-12-10.json';
import teamsFixture from './fixtures/teams-2026-11-03.json';
import standingsFixture from './fixtures/standings-2026-11-03.json';
import {
  espnScheduleEventSchema,
  espnStandingsSchema,
  espnTeamDetailSchema,
  espnTeamScheduleSchema,
  espnTeamsSchema,
} from './espnSchemas';
import { normalizeEspnStandings, teamsById } from './normalizeEspn';
import {
  conferencePlacing,
  normalizeEspnTeamDetail,
  overallRecordSummary,
} from './normalizeTeamDetail';
import {
  normalizeEspnTeamSchedule,
  normalizeScheduleEvent,
  pickBroadcast,
} from './normalizeTeamSchedule';
import { parseOrThrow } from '../schemas';
import { teamScheduleEntrySchema, teamSchema } from '../schemas';
import { calculateStreak, toFormResults } from '../../lib/teamForm';

const teams = teamsById(parseOrThrow(espnTeamsSchema, teamsFixture, 'teams'));
const conferences = normalizeEspnStandings(
  parseOrThrow(espnStandingsSchema, standingsFixture, 'standings'),
  teams,
);

describe('espnTeamDetailSchema', () => {
  it('still parses the captured team response', () => {
    expect(() => parseOrThrow(espnTeamDetailSchema, teamFixture, 'team')).not.toThrow();
  });
});

describe('overallRecordSummary', () => {
  it('reads the overall record, not the home or road split', () => {
    const detail = parseOrThrow(espnTeamDetailSchema, teamFixture, 'team');

    // The payload carries 16-8 overall, 7-2 at home and 9-6 away.
    expect(overallRecordSummary(detail)).toBe('16-8');
  });

  it('has no record when the source sends none', () => {
    expect(overallRecordSummary({ team: { id: '2' } } as never)).toBeUndefined();
  });
});

describe('conferencePlacing', () => {
  it('finds a team and its position in the conference', () => {
    const placing = conferencePlacing('2', conferences);

    expect(placing?.conference).toBe('east');
    expect(placing?.rank).toBeGreaterThan(0);
    expect(placing?.rank).toBeLessThanOrEqual(15);
  });

  it('has no placing for a team the standings have never heard of', () => {
    expect(conferencePlacing('9999', conferences)).toBeUndefined();
  });
});

describe('normalizeEspnTeamDetail', () => {
  const detail = parseOrThrow(espnTeamDetailSchema, teamFixture, 'team');
  const team = normalizeEspnTeamDetail(detail, conferences);

  it('satisfies the domain schema', () => {
    expect(() => parseOrThrow(teamSchema, team, 'team')).not.toThrow();
  });

  it('carries the identity the header shows', () => {
    expect(team).toMatchObject({
      id: '2',
      name: 'Celtics',
      displayName: 'Boston Celtics',
      abbreviation: 'BOS',
      record: '16-8',
    });
  });

  it('reads the colour as a hex the UI can use', () => {
    expect(team.color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('takes the conference from the standings, not from standingSummary', () => {
    // standingSummary says "2nd in Atlantic Division" — a division. The chip
    // claims a conference, so the two must not be confused.
    expect(detail.team.standingSummary).toMatch(/Division/);
    expect(team.conference).toBe('east');
  });

  it('falls back to a conference rather than failing when standings omit the team', () => {
    const unknown = normalizeEspnTeamDetail(detail, []);

    expect(unknown.conference).toBe('east');
    expect(unknown.conferenceRank).toBeUndefined();
  });
});

describe('pickBroadcast', () => {
  it('prefers TV', () => {
    expect(
      pickBroadcast([
        { type: { shortName: 'Radio' }, media: { shortName: 'WBZ' } },
        { type: { shortName: 'TV' }, media: { shortName: 'NBC' } },
      ]),
    ).toBe('NBC');
  });

  it('takes streaming when there is no TV listing', () => {
    expect(
      pickBroadcast([
        { type: { shortName: 'Streaming' }, media: { shortName: 'Prime Video' } },
      ]),
    ).toBe('Prime Video');
  });

  it('does not offer the radio as a way to watch', () => {
    expect(
      pickBroadcast([{ type: { shortName: 'Radio' }, media: { shortName: 'ERADM' } }]),
    ).toBeUndefined();
  });

  it('has nothing to say about a game with no listings', () => {
    // A game already played carries an empty array, not an absent key.
    expect(pickBroadcast([])).toBeUndefined();
  });
});

describe('normalizeEspnTeamSchedule', () => {
  const schedule = parseOrThrow(espnTeamScheduleSchema, scheduleFixture, 'schedule');
  const entries = normalizeEspnTeamSchedule(schedule, teams);

  it('normalizes every event in the captured response', () => {
    expect(entries).toHaveLength(schedule.events.length);
  });

  it('produces entries that satisfy the domain schema', () => {
    for (const entry of entries) {
      expect(() =>
        parseOrThrow(teamScheduleEntrySchema, entry, entry.gameId),
      ).not.toThrow();
    }
  });

  it('orients every entry to Boston rather than to home and away', () => {
    // The opponent is never us, whichever side of the fixture we were on.
    for (const entry of entries) {
      expect(entry.opponent.id).not.toBe('2');
    }
  });

  it('reads home and away from Boston side of the fixture', () => {
    // Named games, because "some are home and some are away" stays true when
    // the flag is inverted.
    const byId = new Map(entries.map((entry) => [entry.gameId, entry]));

    expect(byId.get('401909330')?.isHome).toBe(true); // ATL @ BOS
    expect(byId.get('401910052')?.isHome).toBe(false); // BOS @ SA
    expect(byId.get('401909456')?.isHome).toBe(true); // SA VS BOS, upcoming
  });

  it('gives the opponent the colour the schedule payload does not carry', () => {
    // competitor.team has no `color` at all, so this can only have come from
    // the teams endpoint. Asserting the actual colour rather than "is a hex",
    // which the fallback would also satisfy.
    const atlanta = entries.find((entry) => entry.opponent.abbreviation === 'ATL');

    expect(atlanta?.opponent.color.toLowerCase()).toBe('#c8102e');
  });

  it('scores the played games and leaves the upcoming ones unscored', () => {
    const played = entries.filter((entry) => entry.state.status === 'final');
    const upcoming = entries.filter((entry) => entry.state.status === 'scheduled');

    expect(played.length).toBeGreaterThan(0);
    expect(upcoming.length).toBeGreaterThan(0);

    for (const entry of played) {
      expect(typeof entry.teamScore).toBe('number');
      expect(typeof entry.opponentScore).toBe('number');
    }
    for (const entry of upcoming) {
      // Absent, not zero: nobody has scored nothing yet.
      expect(entry.teamScore).toBeUndefined();
      expect(entry.opponentScore).toBeUndefined();
    }
  });

  /**
   * Two independent readings of the same fact. The team endpoint reports
   * `streak: 4` as a bare number, and the schedule's last four results are
   * wins. Deriving the streak and finding it agrees is the check that the
   * orientation above is right — a schedule read from the wrong side would
   * produce L4 from exactly the same bytes.
   */
  it('derives a streak that agrees with what the team endpoint reports', () => {
    const detail = parseOrThrow(espnTeamDetailSchema, teamFixture, 'team');
    const reported = detail.team.record?.items
      ?.find((item) => item.type === 'total')
      ?.stats?.find((stat) => stat.name === 'streak')?.value;

    expect(reported).toBe(4);
    expect(calculateStreak(entries)).toBe('W4');
  });

  it('reads the result of a game Boston lost from Boston point of view', () => {
    const results = toFormResults(entries);
    const losses = results.filter((result) => result.result === 'loss');

    expect(losses.length).toBeGreaterThan(0);
    for (const loss of losses) {
      expect(loss.teamScore).toBeLessThan(loss.opponentScore);
      expect(loss.margin).toBeLessThan(0);
    }
  });

  it('drops a scoreline that names only one side', () => {
    // Never seen from ESPN, and the one shape that must not get through: the
    // schema rejects a half scoreline, so letting one past here would turn a
    // provider response into a validation failure the user sees.
    const halved = structuredClone(
      parseOrThrow(espnScheduleEventSchema, scheduleFixture.events[0], 'event'),
    );
    const opponent = halved.competitions[0]?.competitors.find(
      (side) => side.team.id !== '2',
    );
    delete opponent?.score;

    const entry = normalizeScheduleEvent(halved, '2', teams);

    expect(entry?.teamScore).toBeUndefined();
    expect(entry?.opponentScore).toBeUndefined();
    expect(() => parseOrThrow(teamScheduleEntrySchema, entry, 'entry')).not.toThrow();
  });

  it('skips an event the team is not actually in', () => {
    const event = parseOrThrow(
      espnScheduleEventSchema,
      scheduleFixture.events[0],
      'event',
    );

    expect(normalizeScheduleEvent(event, '9999', teams)).toBeNull();
  });
});
