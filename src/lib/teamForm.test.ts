import { describe, expect, it } from 'vitest';
import { aScheduleEntry, aTeam, finalState, liveState } from '../test/builders';
import { calculateStreak, margin, toFormResults } from './teamForm';

const scheduledState = {
  status: 'scheduled' as const,
  tipoff: '2026-12-12T01:00:00.000Z',
};

/** A played game on a given date, won or lost by the given margin. */
function played(startsAt: string, by: number, overrides = {}) {
  return aScheduleEntry({
    gameId: `g-${startsAt}`,
    startsAt,
    state: finalState,
    teamScore: 110,
    opponentScore: 110 - by,
    ...overrides,
  });
}

describe('margin', () => {
  it('is positive for a win and negative for a loss', () => {
    expect(margin(121, 108)).toBe(13);
    expect(margin(104, 112)).toBe(-8);
  });

  it('is zero only when the scores match', () => {
    expect(margin(100, 100)).toBe(0);
  });
});

describe('toFormResults', () => {
  it('reads a win and a loss from the team point of view', () => {
    const results = toFormResults([
      played('2026-11-01T00:00:00.000Z', 13),
      played('2026-11-03T00:00:00.000Z', -8),
    ]);

    expect(results.map((r) => r.result)).toEqual(['loss', 'win']);
    expect(results.map((r) => r.margin)).toEqual([-8, 13]);
  });

  it('orders newest first, whatever order the source sent', () => {
    const results = toFormResults([
      played('2026-11-05T00:00:00.000Z', 1),
      played('2026-11-01T00:00:00.000Z', 2),
      played('2026-11-09T00:00:00.000Z', 3),
    ]);

    expect(results.map((r) => r.margin)).toEqual([3, 1, 2]);
  });

  it('leaves out a game that has not been played', () => {
    const results = toFormResults([
      played('2026-11-01T00:00:00.000Z', 13),
      aScheduleEntry({
        gameId: 'upcoming',
        startsAt: '2026-12-12T01:00:00.000Z',
        state: scheduledState,
        teamScore: undefined,
        opponentScore: undefined,
      }),
    ]);

    expect(results).toHaveLength(1);
    expect(results[0]?.gameId).not.toBe('upcoming');
  });

  it('leaves out a game that is still being played, score or no score', () => {
    // A live game has a score but not yet a result. Counting one would let a
    // streak flip back and forth during the fourth quarter.
    const results = toFormResults([
      aScheduleEntry({
        gameId: 'live',
        state: liveState,
        teamScore: 61,
        opponentScore: 58,
      }),
    ]);

    expect(results).toEqual([]);
  });

  it('leaves out a final game the source scored level, which basketball cannot produce', () => {
    // In practice this is a postponed game carried as 0-0, not a real tie.
    const results = toFormResults([
      played('2026-11-01T00:00:00.000Z', 0, { teamScore: 0, opponentScore: 0 }),
    ]);

    expect(results).toEqual([]);
  });

  it('carries the opponent and whether the game was at home', () => {
    const results = toFormResults([
      aScheduleEntry({
        isHome: false,
        opponent: aTeam({ id: 'cle', abbreviation: 'CLE', name: 'Cavaliers' }),
        teamScore: 104,
        opponentScore: 112,
      }),
    ]);

    expect(results[0]?.isHome).toBe(false);
    expect(results[0]?.opponent.abbreviation).toBe('CLE');
    expect(results[0]?.teamScore).toBe(104);
    expect(results[0]?.opponentScore).toBe(112);
  });
});

describe('calculateStreak', () => {
  it('counts a run of wins', () => {
    expect(
      calculateStreak([
        played('2026-11-01T00:00:00.000Z', 5),
        played('2026-11-03T00:00:00.000Z', 8),
        played('2026-11-05T00:00:00.000Z', 2),
        played('2026-11-07T00:00:00.000Z', 11),
      ]),
    ).toBe('W4');
  });

  it('counts a run of losses', () => {
    expect(
      calculateStreak([
        played('2026-11-03T00:00:00.000Z', -4),
        played('2026-11-05T00:00:00.000Z', -9),
      ]),
    ).toBe('L2');
  });

  it('stops at the first different result', () => {
    expect(
      calculateStreak([
        played('2026-11-01T00:00:00.000Z', 7), // won, but three games ago
        played('2026-11-03T00:00:00.000Z', -4),
        played('2026-11-05T00:00:00.000Z', -9),
      ]),
    ).toBe('L2');
  });

  it('reads a single game', () => {
    expect(calculateStreak([played('2026-11-01T00:00:00.000Z', 3)])).toBe('W1');
  });

  it('is null when the team has not played', () => {
    expect(calculateStreak([])).toBeNull();
    expect(
      calculateStreak([
        aScheduleEntry({
          state: scheduledState,
          teamScore: undefined,
          opponentScore: undefined,
        }),
      ]),
    ).toBeNull();
  });

  it('is not broken by a game still to come', () => {
    // The next fixture is already on the schedule; it must not end the run.
    expect(
      calculateStreak([
        played('2026-11-05T00:00:00.000Z', 6),
        played('2026-11-07T00:00:00.000Z', 4),
        aScheduleEntry({
          gameId: 'upcoming',
          startsAt: '2026-12-12T01:00:00.000Z',
          state: scheduledState,
          teamScore: undefined,
          opponentScore: undefined,
        }),
      ]),
    ).toBe('W2');
  });
});
