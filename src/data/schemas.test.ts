/**
 * The team-page schemas, against the shapes the providers will hand them.
 *
 * These exist to pin the rules that are easy to violate by accident and
 * invisible when violated — a half-written scoreline, a rank outside its own
 * field, an age of zero — rather than to re-state the types.
 */

import { describe, expect, it } from 'vitest';
import { aScheduleEntry, aTeam } from '../test/builders';
import {
  injurySchema,
  newsItemSchema,
  rosterEntrySchema,
  teamLeaderSchema,
  teamScheduleEntrySchema,
  teamSchema,
  teamStatLineSchema,
} from './schemas';

describe('teamSchema', () => {
  const celtics = { ...aTeam(), conference: 'east' as const, conferenceRank: 2 };

  it('accepts a team with its conference standing', () => {
    expect(teamSchema.safeParse(celtics).success).toBe(true);
  });

  it('accepts a team that does not have a standing yet', () => {
    const { conferenceRank: _omitted, ...withoutRank } = celtics;
    expect(teamSchema.safeParse(withoutRank).success).toBe(true);
  });

  it('rejects a conference rank from outside a conference', () => {
    // 15 teams to a conference. A 16th place is a league rank that has wandered
    // into the wrong field, and it would render as "16th in East".
    expect(teamSchema.safeParse({ ...celtics, conferenceRank: 16 }).success).toBe(false);
    expect(teamSchema.safeParse({ ...celtics, conferenceRank: 0 }).success).toBe(false);
  });

  it('rejects a conference it does not recognise', () => {
    expect(teamSchema.safeParse({ ...celtics, conference: 'atlantic' }).success).toBe(
      false,
    );
  });
});

describe('teamStatLineSchema', () => {
  const rating = {
    label: 'Offensive rating',
    value: '113.4',
    rank: 4,
    outOf: 30,
  };

  it('accepts a ranked stat', () => {
    expect(teamStatLineSchema.safeParse(rating).success).toBe(true);
  });

  it('accepts being last', () => {
    expect(teamStatLineSchema.safeParse({ ...rating, rank: 30 }).success).toBe(true);
  });

  it('rejects a rank from outside the field it was ranked against', () => {
    // Caught here rather than at the bar, which clamps and would quietly
    // render a 31st-place stat as best in the league.
    const result = teamStatLineSchema.safeParse({ ...rating, rank: 31 });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['rank']);
  });

  it('rejects a rank of zero', () => {
    expect(teamStatLineSchema.safeParse({ ...rating, rank: 0 }).success).toBe(false);
  });
});

describe('teamScheduleEntrySchema', () => {
  it('accepts a played game', () => {
    expect(teamScheduleEntrySchema.safeParse(aScheduleEntry()).success).toBe(true);
  });

  it('accepts a game with no score at all', () => {
    const upcoming = aScheduleEntry({
      state: { status: 'scheduled', tipoff: '2026-12-12T01:00:00.000Z' },
      teamScore: undefined,
      opponentScore: undefined,
    });

    expect(teamScheduleEntrySchema.safeParse(upcoming).success).toBe(true);
  });

  it('rejects half a scoreline', () => {
    // "104-" renders as a broken score, and the margin would read as the
    // whole of one side's total.
    const half = teamScheduleEntrySchema.safeParse(
      aScheduleEntry({ opponentScore: undefined }),
    );

    expect(half.success).toBe(false);
    expect(half.error?.issues[0]?.path).toEqual(['teamScore']);

    expect(
      teamScheduleEntrySchema.safeParse(aScheduleEntry({ teamScore: undefined })).success,
    ).toBe(false);
  });

  it('accepts a game nobody is broadcasting', () => {
    // The captured upcoming game carries Streaming and Radio but no TV.
    expect(
      teamScheduleEntrySchema.safeParse(aScheduleEntry({ broadcast: undefined })).success,
    ).toBe(true);
  });
});

describe('injurySchema', () => {
  const holiday = {
    playerName: 'Jrue Holiday',
    position: 'G',
    injury: 'Ankle',
    note: 'Game-time decision',
    status: 'questionable' as const,
    statusLabel: 'Questionable',
  };

  it('accepts an injury as the design shows one', () => {
    expect(injurySchema.safeParse(holiday).success).toBe(true);
  });

  it('accepts a status it does not recognise, carrying the source label', () => {
    // Only "Out" has ever been captured, so the set is not treated as closed.
    const odd = { ...holiday, status: 'unknown' as const, statusLabel: 'Day-To-Day' };

    expect(injurySchema.safeParse(odd).success).toBe(true);
  });

  it('still requires a label for an unknown status, so the badge says something', () => {
    expect(
      injurySchema.safeParse({ ...holiday, status: 'unknown', statusLabel: '' }).success,
    ).toBe(false);
  });

  it('accepts an injury with no note', () => {
    const { note: _omitted, ...withoutNote } = holiday;
    expect(injurySchema.safeParse(withoutNote).success).toBe(true);
  });
});

describe('newsItemSchema', () => {
  const article = {
    id: '44679680',
    headline: 'Updated NBA championship and MVP odds',
    category: 'NBA',
    publishedAt: '2026-12-09T18:25:07.000Z',
    thumbnailUrl: 'https://a.espncdn.com/photo/2026/1209/r1757751_1296x729_16-9.jpg',
    url: 'https://www.espn.com/nba/story/_/id/44679680',
  };

  it('accepts an article', () => {
    expect(newsItemSchema.safeParse(article).success).toBe(true);
  });

  it('accepts an article with no thumbnail or category', () => {
    const { thumbnailUrl: _t, category: _c, ...bare } = article;
    expect(newsItemSchema.safeParse(bare).success).toBe(true);
  });

  it('rejects a publish time that is not an instant', () => {
    // timeAgo subtracts from this; a loose string would read as "just now"
    // for ever rather than failing.
    expect(
      newsItemSchema.safeParse({ ...article, publishedAt: '9 December' }).success,
    ).toBe(false);
  });

  it('rejects a link that is not a URL', () => {
    expect(newsItemSchema.safeParse({ ...article, url: '/nba/story' }).success).toBe(
      false,
    );
  });
});

describe('teamLeaderSchema', () => {
  const leader = {
    stat: 'points' as const,
    playerId: 'tatum',
    name: 'Jayson Tatum',
    value: 27.4,
  };

  it('accepts a leader', () => {
    expect(teamLeaderSchema.safeParse(leader).success).toBe(true);
  });

  it('rejects a stat the cards cannot show', () => {
    expect(teamLeaderSchema.safeParse({ ...leader, stat: 'steals' }).success).toBe(false);
  });

  it('needs a player id, because the card links to one', () => {
    expect(teamLeaderSchema.safeParse({ ...leader, playerId: '' }).success).toBe(false);
  });
});

describe('rosterEntrySchema', () => {
  const entry = {
    playerId: 'tatum',
    name: 'Jayson Tatum',
    position: 'F',
    jerseyNumber: '0',
    height: `6' 8"`,
    age: 28,
  };

  it('accepts a roster entry with height and age', () => {
    expect(rosterEntrySchema.safeParse(entry).success).toBe(true);
  });

  it('accepts an empty height, the way it accepts an empty jersey', () => {
    expect(rosterEntrySchema.safeParse({ ...entry, height: '' }).success).toBe(true);
  });

  it('rejects an age of zero rather than treating it as missing', () => {
    // Nobody is 0 years old, so a zero is a parsing failure wearing a number.
    expect(rosterEntrySchema.safeParse({ ...entry, age: 0 }).success).toBe(false);
  });

  it('accepts a player whose age the source omits', () => {
    const { age: _omitted, ...withoutAge } = entry;
    expect(rosterEntrySchema.safeParse(withoutAge).success).toBe(true);
  });
});
