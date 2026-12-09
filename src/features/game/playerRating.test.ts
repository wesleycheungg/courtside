import { describe, expect, it } from 'vitest';
import {
  MAX_RATING,
  MIN_RATING,
  RATING_MINUTES_FLOOR,
  calculatePlayerRating,
  gameScore,
  isRated,
  pickPlayerOfTheGame,
  ratingTone,
  type RatingStats,
} from './playerRating';
import { aBoxScore, aStatLine } from '../../test/builders';

/** A line with every stat at zero, so each test states only what it exercises. */
function line(overrides: Partial<RatingStats> = {}): RatingStats {
  return {
    minutes: 0,
    points: 0,
    rebounds: 0,
    assists: 0,
    fieldGoalsMade: 0,
    fieldGoalsAttempted: 0,
    freeThrowsMade: 0,
    freeThrowsAttempted: 0,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    ...overrides,
  };
}

describe('gameScore', () => {
  it('scores a line by the published weights', () => {
    // 28 + 0.4(10) − 0.7(19) − 0.4(7−6) + 0.5(9) + 0.7(5) + 1 + 0.7(1) − 2
    //  = 28 + 4 − 13.3 − 0.4 + 4.5 + 3.5 + 1 + 0.7 − 2
    expect(
      gameScore(
        line({
          points: 28,
          rebounds: 9,
          assists: 5,
          fieldGoalsMade: 10,
          fieldGoalsAttempted: 19,
          freeThrowsMade: 6,
          freeThrowsAttempted: 7,
          steals: 1,
          blocks: 1,
          turnovers: 2,
        }),
      ),
    ).toBeCloseTo(26, 5);
  });

  it('charges a missed free throw but not a made one', () => {
    const made = gameScore(line({ freeThrowsMade: 2, freeThrowsAttempted: 2 }));
    const missed = gameScore(line({ freeThrowsMade: 0, freeThrowsAttempted: 2 }));

    expect(made).toBe(0);
    expect(missed).toBeCloseTo(-0.8, 5);
  });

  it('counts an empty line as nothing rather than as a penalty', () => {
    expect(gameScore(line())).toBe(0);
  });
});

describe('calculatePlayerRating', () => {
  /**
   * The anchors the scale was calibrated against. These are the numbers that
   * decide whether the badge feels right, so they are pinned rather than
   * described: changing a constant in the module has to come here and be
   * argued for.
   */
  const anchors: ReadonlyArray<[string, RatingStats, number]> = [
    [
      'an ordinary rotation night',
      line({
        minutes: 25,
        points: 12,
        rebounds: 4,
        assists: 2,
        fieldGoalsMade: 5,
        fieldGoalsAttempted: 11,
        freeThrowsMade: 2,
        freeThrowsAttempted: 2,
        steals: 1,
        turnovers: 1,
      }),
      6.4,
    ],
    [
      'a strong starter',
      line({
        minutes: 33,
        points: 25,
        rebounds: 8,
        assists: 5,
        fieldGoalsMade: 9,
        fieldGoalsAttempted: 17,
        freeThrowsMade: 5,
        freeThrowsAttempted: 6,
        steals: 1,
        blocks: 1,
        turnovers: 2,
      }),
      8.5,
    ],
    [
      'a 40-point triple-double',
      line({
        minutes: 40,
        points: 40,
        rebounds: 12,
        assists: 10,
        fieldGoalsMade: 14,
        fieldGoalsAttempted: 25,
        freeThrowsMade: 10,
        freeThrowsAttempted: 12,
        steals: 2,
        blocks: 1,
        turnovers: 4,
      }),
      9.6,
    ],
    [
      'a quiet ten minutes off the bench',
      line({
        minutes: 10,
        points: 2,
        rebounds: 1,
        fieldGoalsMade: 1,
        fieldGoalsAttempted: 4,
        turnovers: 1,
      }),
      5.3,
    ],
    [
      'a bad night',
      line({
        minutes: 20,
        points: 4,
        rebounds: 2,
        assists: 1,
        fieldGoalsMade: 1,
        fieldGoalsAttempted: 8,
        freeThrowsMade: 2,
        freeThrowsAttempted: 4,
        turnovers: 3,
      }),
      3.7,
    ],
    [
      'a disaster',
      line({
        minutes: 30,
        rebounds: 1,
        fieldGoalsAttempted: 10,
        turnovers: 6,
      }),
      1.8,
    ],
  ];

  it.each(anchors)('rates %s %d', (_label, stats, expected) => {
    expect(calculatePlayerRating(stats)).toBe(expected);
  });

  it('reads a line that produced exactly what its minutes implied as average', () => {
    // Why the minutes floor exists: a player with no minutes has a surplus of
    // zero, which is the definition of average. The number is correct and
    // completely meaningless, so it is never shown.
    expect(calculatePlayerRating(line())).toBe(6.5);
  });

  it('credits the same line more the fewer minutes it took', () => {
    const stats = {
      points: 14,
      rebounds: 5,
      assists: 3,
      fieldGoalsMade: 6,
      fieldGoalsAttempted: 11,
    };

    const bench = calculatePlayerRating(line({ ...stats, minutes: 14 }));
    const starter = calculatePlayerRating(line({ ...stats, minutes: 34 }));

    expect(bench).toBeGreaterThan(starter);
  });

  it('rewards points, rebounds, assists, steals and blocks', () => {
    const base = line({
      minutes: 25,
      points: 10,
      fieldGoalsMade: 4,
      fieldGoalsAttempted: 9,
    });
    const rating = calculatePlayerRating(base);

    for (const better of [
      { points: 16, fieldGoalsMade: 7 },
      { rebounds: 8 },
      { assists: 6 },
      { steals: 3 },
      { blocks: 3 },
    ]) {
      expect(calculatePlayerRating({ ...base, ...better })).toBeGreaterThan(rating);
    }
  });

  it('penalises turnovers and missed shots', () => {
    const base = line({
      minutes: 25,
      points: 10,
      fieldGoalsMade: 4,
      fieldGoalsAttempted: 9,
    });
    const rating = calculatePlayerRating(base);

    for (const worse of [
      { turnovers: 5 },
      { fieldGoalsAttempted: 18 },
      { freeThrowsAttempted: 6 },
    ]) {
      expect(calculatePlayerRating({ ...base, ...worse })).toBeLessThan(rating);
    }
  });

  /**
   * The curve asymptotes rather than clamping, so there is no input — however
   * silly — that can leave the scale or pile up on a boundary.
   */
  it.each([
    [
      'a 100-point game',
      line({ minutes: 48, points: 100, fieldGoalsMade: 40, fieldGoalsAttempted: 50 }),
    ],
    [
      'every stat enormous',
      line({
        minutes: 48,
        points: 500,
        rebounds: 99,
        assists: 99,
        steals: 99,
        blocks: 99,
      }),
    ],
    ['nothing but turnovers', line({ minutes: 48, turnovers: 60 })],
    ['nothing but missed shots', line({ minutes: 48, fieldGoalsAttempted: 99 })],
  ])('keeps %s inside the scale', (_label, stats) => {
    const rating = calculatePlayerRating(stats);

    expect(rating).toBeGreaterThanOrEqual(MIN_RATING);
    expect(rating).toBeLessThanOrEqual(MAX_RATING);
  });

  it('reports one decimal place, never a long float', () => {
    const rating = calculatePlayerRating(
      line({
        minutes: 23.7,
        points: 13,
        rebounds: 7,
        assists: 4,
        fieldGoalsMade: 5,
        fieldGoalsAttempted: 12,
      }),
    );

    expect(rating * 10).toBe(Math.round(rating * 10));
  });
});

describe('isRated', () => {
  it.each([
    [0, false],
    [4.9, false],
    [RATING_MINUTES_FLOOR, true],
    [30, true],
  ])('rates %d minutes: %s', (minutes, expected) => {
    expect(isRated({ minutes })).toBe(expected);
  });
});

describe('ratingTone', () => {
  it.each([
    [1, 'below'],
    [5.9, 'below'],
    [6, 'par'],
    [7.9, 'par'],
    // Above the green band but not the best in the game: still green, because
    // the third colour means "best on the floor", not "above 8".
    [9.2, 'par'],
  ] as const)('reads %d as %s', (rating, expected) => {
    expect(ratingTone(rating, false)).toBe(expected);
  });

  it('lets player of the game beat the band it would otherwise fall in', () => {
    expect(ratingTone(9.6, true)).toBe('best');
    // A low-scoring game still has a best player in it.
    expect(ratingTone(5.4, true)).toBe('best');
  });
});

describe('pickPlayerOfTheGame', () => {
  it('picks the best rating across both teams, not the home side', () => {
    const box = aBoxScore({
      home: [aStatLine({ playerId: 'ordinary', points: 11, minutes: 28 })],
      away: [aStatLine({ playerId: 'enormous', points: 44, rebounds: 14, assists: 11 })],
    });

    expect(pickPlayerOfTheGame(box)).toBe('enormous');
  });

  it('ignores a player under the minutes floor however well they played', () => {
    const box = aBoxScore({
      home: [aStatLine({ playerId: 'starter', points: 24, minutes: 33 })],
      away: [
        aStatLine({
          playerId: 'cameo',
          minutes: 2,
          points: 9,
          fieldGoalsMade: 3,
          fieldGoalsAttempted: 3,
        }),
      ],
    });

    expect(pickPlayerOfTheGame(box)).toBe('starter');
  });

  it('names nobody when the game has no box score yet', () => {
    expect(pickPlayerOfTheGame({ away: [], home: [] })).toBeUndefined();
  });

  it('names nobody when every player is under the minutes floor', () => {
    expect(
      pickPlayerOfTheGame({
        away: [aStatLine({ playerId: 'a', minutes: 3 })],
        home: [aStatLine({ playerId: 'b', minutes: 1 })],
      }),
    ).toBeUndefined();
  });

  it('breaks an exact tie the same way every time', () => {
    const tie = { minutes: 30, points: 20, rebounds: 5, assists: 5 };
    const box = {
      away: [aStatLine({ ...tie, playerId: 'zane' })],
      home: [aStatLine({ ...tie, playerId: 'adam' })],
    };

    // Identical lines, so the id decides — and it decides consistently
    // regardless of which side the player happens to be listed on.
    expect(pickPlayerOfTheGame(box)).toBe('adam');
    expect(pickPlayerOfTheGame({ away: box.home, home: box.away })).toBe('adam');
  });

  it('prefers the higher scorer when two lines rate identically', () => {
    const box = {
      away: [aStatLine({ playerId: 'scorer', minutes: 30, points: 25, turnovers: 5 })],
      home: [aStatLine({ playerId: 'quiet', minutes: 30, points: 20, turnovers: 0 })],
    };

    expect(pickPlayerOfTheGame(box)).toBe('scorer');
  });
});
