import { describe, expect, it } from 'vitest';
import {
  type SideTotals,
  calculateTeamRatings,
  estimatePossessions,
  sharedPossessions,
} from './teamRatings';

/**
 * Boston's real season totals, read off the captured by-team fixture
 * (`splitId: "0"` for the team, `"900"` for its opponents). Written as
 * literals rather than imported, so the expectations below are pinned to
 * numbers a reviewer can check by hand rather than to whatever the
 * normalizer happens to produce today.
 */
const BOSTON: SideTotals = {
  points: 2671,
  fieldGoalsAttempted: 2115,
  freeThrowsAttempted: 511,
  offensiveRebounds: 309,
  turnovers: 338,
};

const BOSTON_OPPONENTS: SideTotals = {
  points: 2465,
  fieldGoalsAttempted: 2030,
  freeThrowsAttempted: 532,
  offensiveRebounds: 298,
  turnovers: 374,
};

const GAMES_PLAYED = 24;

describe('estimatePossessions', () => {
  it('counts one side by the published estimate', () => {
    // 2115 + 0.44(511) - 309 + 338 = 2368.84
    expect(estimatePossessions(BOSTON)).toBeCloseTo(2368.84, 2);
    // 2030 + 0.44(532) - 298 + 374 = 2340.08
    expect(estimatePossessions(BOSTON_OPPONENTS)).toBeCloseTo(2340.08, 2);
  });

  it('charges a free throw attempt 0.44 of a possession, not a whole one', () => {
    const base = estimatePossessions(BOSTON);
    const withMore = estimatePossessions({
      ...BOSTON,
      freeThrowsAttempted: BOSTON.freeThrowsAttempted + 100,
    });

    expect(withMore - base).toBeCloseTo(44, 6);
  });

  it('buys a possession back for every offensive rebound', () => {
    const base = estimatePossessions(BOSTON);
    const withMore = estimatePossessions({
      ...BOSTON,
      offensiveRebounds: BOSTON.offensiveRebounds + 10,
    });

    expect(withMore - base).toBeCloseTo(-10, 6);
  });

  it('spends a possession on every turnover', () => {
    const base = estimatePossessions(BOSTON);
    const withMore = estimatePossessions({
      ...BOSTON,
      turnovers: BOSTON.turnovers + 10,
    });

    expect(withMore - base).toBeCloseTo(10, 6);
  });
});

describe('sharedPossessions', () => {
  it('averages the two sides rather than trusting either', () => {
    // (2368.84 + 2340.08) / 2 = 2354.46
    expect(sharedPossessions(BOSTON, BOSTON_OPPONENTS)).toBeCloseTo(2354.46, 2);
  });

  it('is symmetric', () => {
    expect(sharedPossessions(BOSTON, BOSTON_OPPONENTS)).toBeCloseTo(
      sharedPossessions(BOSTON_OPPONENTS, BOSTON),
      6,
    );
  });
});

describe('calculateTeamRatings', () => {
  const ratings = calculateTeamRatings(BOSTON, BOSTON_OPPONENTS, GAMES_PLAYED);

  it('rates Boston 113.4 offensively and 104.7 defensively', () => {
    // 100 x 2671 / 2354.46 and 100 x 2465 / 2354.46
    expect(ratings?.offensive).toBeCloseTo(113.44, 2);
    expect(ratings?.defensive).toBeCloseTo(104.69, 2);
  });

  it('puts Boston at a pace of 98.1', () => {
    // 2354.46 / 24
    expect(ratings?.pace).toBeCloseTo(98.1, 1);
  });

  /**
   * The property that justifies one shared possession estimate instead of
   * each side's own. Rating the offence against team possessions and the
   * defence against opponent possessions reads Boston's net as 7.42, while
   * they actually outscored opponents by 8.75 per 100 — a gap of more than a
   * point, caused only by the choice of denominator. Sharing the estimate
   * makes the net rating mean what a reader thinks it means.
   */
  it('makes net rating exactly the point differential per 100 possessions', () => {
    const poss = sharedPossessions(BOSTON, BOSTON_OPPONENTS);
    const differentialPer100 = (100 * (BOSTON.points - BOSTON_OPPONENTS.points)) / poss;

    expect(ratings?.net).toBeCloseTo(differentialPer100, 10);
    expect(ratings?.net).toBeCloseTo(8.75, 2);
  });

  it('reports raw numbers, leaving rounding to the edge', () => {
    // Ranking happens on these values, so rounding here would manufacture
    // ties between teams that are not actually level.
    expect(ratings?.offensive).not.toBe(113.4);
  });

  it('has no rating for a team that has not played', () => {
    const none: SideTotals = {
      points: 0,
      fieldGoalsAttempted: 0,
      freeThrowsAttempted: 0,
      offensiveRebounds: 0,
      turnovers: 0,
    };

    expect(calculateTeamRatings(none, none, 0)).toBeNull();
  });

  it('has no rating when the totals exist but the game count does not', () => {
    // Contradictory, and therefore exactly the shape a corrupt payload takes.
    // Without its own guard this divides by zero and reports a pace of
    // Infinity, which would render as a number rather than as a dash.
    expect(calculateTeamRatings(BOSTON, BOSTON_OPPONENTS, 0)).toBeNull();
  });

  it('has no rating when nobody has used a possession, however many games are claimed', () => {
    const none: SideTotals = {
      points: 0,
      fieldGoalsAttempted: 0,
      freeThrowsAttempted: 0,
      offensiveRebounds: 0,
      turnovers: 0,
    };

    expect(calculateTeamRatings(none, none, 5)).toBeNull();
  });

  it('rates a team that is worse than its opponents negatively', () => {
    const weak = calculateTeamRatings(BOSTON_OPPONENTS, BOSTON, GAMES_PLAYED);

    expect(weak?.net).toBeCloseTo(-8.75, 2);
    expect(weak?.offensive).toBeCloseTo(104.69, 2);
  });
});
