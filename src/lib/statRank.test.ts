import { describe, expect, it } from 'vitest';
import { rankBy, rankFill } from './statRank';

describe('rankBy', () => {
  it('puts the biggest value first when higher is better', () => {
    expect(rankBy([110, 118, 104], 'higher')).toEqual([2, 1, 3]);
  });

  it('puts the smallest value first when lower is better', () => {
    // A defensive rating: the stingiest defence in the league is first.
    expect(rankBy([112.4, 104.7, 118.9], 'lower')).toEqual([2, 1, 3]);
  });

  it('returns ranks in the order the values arrived, not sorted order', () => {
    // The caller holds a parallel array of teams, so position has to survive.
    expect(rankBy([1, 9, 5], 'higher')).toEqual([3, 1, 2]);
  });

  it('gives tied values the same rank', () => {
    expect(rankBy([10, 10, 5], 'higher')).toEqual([1, 1, 3]);
  });

  it('skips the ranks a tie consumed, so the field still ends at its size', () => {
    // Competition ranking: 1, 2, 2, 4 — there is no 3rd when two are 2nd.
    expect(rankBy([10, 8, 8, 5], 'higher')).toEqual([1, 2, 2, 4]);
  });

  it('ranks a single value first', () => {
    expect(rankBy([42], 'higher')).toEqual([1]);
    expect(rankBy([42], 'lower')).toEqual([1]);
  });

  it('ranks nothing when there is nothing to rank', () => {
    expect(rankBy([], 'higher')).toEqual([]);
  });

  it('leaves the caller list alone', () => {
    const values = [3, 1, 2];
    rankBy(values, 'higher');
    expect(values).toEqual([3, 1, 2]);
  });

  it('refuses a value it cannot rank, rather than ranking it first', () => {
    // The quiet failure is the dangerous one: NaN is not found in the sorted
    // copy, which reads as rank 0, which fills the bar completely and
    // presents a broken number as the best in the league.
    expect(() => rankBy([110, Number.NaN, 104], 'higher')).toThrow(/index 1/);
    expect(() => rankBy([110, Number.POSITIVE_INFINITY], 'higher')).toThrow();
  });

  it('separates two teams that round to the same number', () => {
    // Ratings arrive unrounded precisely so this is a rank apart, not a tie.
    expect(rankBy([113.44, 113.441], 'higher')).toEqual([2, 1]);
  });
});

describe('rankFill', () => {
  it('fills the bar for the best rank in the league', () => {
    expect(rankFill(1, 30)).toBe(1);
  });

  it('leaves a sliver for the worst rank rather than nothing', () => {
    // An empty bar reads as "no data", which is a different claim from
    // "last in the league".
    const worst = rankFill(30, 30);
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeCloseTo(1 / 30, 6);
  });

  it('empties as the rank worsens', () => {
    expect(rankFill(1, 30)).toBeGreaterThan(rankFill(15, 30));
    expect(rankFill(15, 30)).toBeGreaterThan(rankFill(30, 30));
  });

  it('stays a fraction of the bar', () => {
    for (let rank = 1; rank <= 30; rank += 1) {
      const fill = rankFill(rank, 30);
      expect(fill).toBeGreaterThan(0);
      expect(fill).toBeLessThanOrEqual(1);
    }
  });

  it('clamps a rank from outside the field', () => {
    expect(rankFill(0, 30)).toBe(1);
    expect(rankFill(99, 30)).toBeCloseTo(1 / 30, 6);
  });

  it('is empty when there is no field to rank against', () => {
    expect(rankFill(1, 0)).toBe(0);
  });
});
