/**
 * The injuries and news normalizers, against the responses ESPN sent on
 * 2026-12-10.
 */

import { describe, expect, it } from 'vitest';
import injuriesFixture from './fixtures/injuries-2026-12-10.json';
import newsFixture from './fixtures/team-news-2-2026-12-10.json';
import { espnInjuriesSchema, espnNewsSchema } from './espnSchemas';
import { injuryStatusOf, normalizeEspnInjuries } from './normalizeInjuries';
import { normalizeEspnTeamNews, pickThumbnail } from './normalizeTeamNews';
import { injurySchema, newsItemSchema, parseOrThrow } from '../schemas';

const injuries = parseOrThrow(espnInjuriesSchema, injuriesFixture, 'injuries');
const news = parseOrThrow(espnNewsSchema, newsFixture, 'news');

const ATLANTA = '1';
const CHARLOTTE = '30';
const BOSTON = '2';

describe('injuryStatusOf', () => {
  it('recognises the three the design shows', () => {
    expect(injuryStatusOf('Out')).toBe('out');
    expect(injuryStatusOf('Questionable')).toBe('questionable');
    expect(injuryStatusOf('Probable')).toBe('probable');
  });

  it('does not care how the source cases or pads it', () => {
    expect(injuryStatusOf('  OUT ')).toBe('out');
    expect(injuryStatusOf('questionable')).toBe('questionable');
  });

  it('calls anything else unknown rather than guessing a bucket', () => {
    // Only "Out" has ever been captured, so the set is treated as open.
    expect(injuryStatusOf('Day-To-Day')).toBe('unknown');
    expect(injuryStatusOf('Suspended')).toBe('unknown');
    expect(injuryStatusOf(undefined)).toBe('unknown');
  });
});

describe('normalizeEspnInjuries', () => {
  const atlanta = normalizeEspnInjuries(injuries, ATLANTA);

  it('reads the injuries for the team asked for', () => {
    expect(atlanta).toHaveLength(5);
    expect(normalizeEspnInjuries(injuries, CHARLOTTE)).toHaveLength(1);
  });

  it('produces rows that satisfy the domain schema', () => {
    for (const injury of atlanta) {
      expect(() => parseOrThrow(injurySchema, injury, injury.playerName)).not.toThrow();
    }
  });

  it('reads the body part and the qualifier the row shows under the name', () => {
    const dort = atlanta.find((injury) => injury.playerName.includes('Dort'));

    expect(dort?.injury).toBe('Shoulder');
    expect(dort?.note).toBe('Sprain');
    expect(dort?.status).toBe('out');
    expect(dort?.statusLabel).toBe('Out');
    expect(dort?.position).toBe('G');
  });

  it('leaves the note off where the source gives no qualifier', () => {
    // About a third of the captured rows have no `details.detail`, which is
    // why the second line is optional rather than assumed.
    const withoutNote = atlanta.filter((injury) => injury.note === undefined);

    expect(withoutNote.length).toBeGreaterThan(0);
    for (const injury of withoutNote) {
      expect('note' in injury).toBe(false);
    }
  });

  /**
   * The empty state is a live case, not a hypothetical: Boston had nobody
   * injured at capture, so they are absent from the array entirely rather
   * than present with an empty list.
   */
  it('has nothing for a team with no injuries, which is how the source says so', () => {
    expect(injuries.injuries.some((group) => group.id === BOSTON)).toBe(false);
    expect(normalizeEspnInjuries(injuries, BOSTON)).toEqual([]);
  });

  it('still names a status when the source sends none', () => {
    const blank = normalizeEspnInjuries(
      {
        injuries: [
          {
            id: '1',
            injuries: [{ athlete: { displayName: 'Nobody' }, details: {} }],
          },
        ],
      },
      '1',
    );

    expect(blank[0]?.status).toBe('unknown');
    expect(blank[0]?.statusLabel).toBe('Unknown');
    // And the badge still has words in it, which the schema insists on.
    expect(() => parseOrThrow(injurySchema, blank[0], 'blank')).not.toThrow();
  });

  it('names an injury the source left undisclosed', () => {
    const vague = normalizeEspnInjuries(
      {
        injuries: [
          {
            id: '1',
            injuries: [{ athlete: { displayName: 'Nobody' }, status: 'Out' }],
          },
        ],
      },
      '1',
    );

    expect(vague[0]?.injury).toBe('Undisclosed');
  });
});

describe('pickThumbnail', () => {
  it('prefers a photograph over a generated graphic', () => {
    expect(
      pickThumbnail([
        { type: 'stitcher', url: 'https://example.test/graphic.png' },
        { type: 'header', url: 'https://example.test/photo.jpg' },
      ]),
    ).toBe('https://example.test/photo.jpg');
  });

  it('takes the graphic when that is all there is', () => {
    // Previews and recaps carry only the generated matchup image, which is a
    // reasonable thumbnail for a fixture.
    expect(pickThumbnail([{ type: 'stitcher', url: 'https://example.test/g.png' }])).toBe(
      'https://example.test/g.png',
    );
  });

  it('has nothing for an article with no images', () => {
    expect(pickThumbnail(undefined)).toBeUndefined();
    expect(pickThumbnail([])).toBeUndefined();
  });
});

describe('normalizeEspnTeamNews', () => {
  const items = normalizeEspnTeamNews(news);

  it('reads every article in the captured response', () => {
    expect(items).toHaveLength(6);
  });

  it('produces items that satisfy the domain schema', () => {
    for (const item of items) {
      expect(() => parseOrThrow(newsItemSchema, item, item.headline)).not.toThrow();
    }
  });

  it('stringifies an id that arrives as a number', () => {
    expect(typeof news.articles[0]?.id).toBe('number');
    for (const item of items) {
      expect(typeof item.id).toBe('string');
    }
  });

  it('uses the article kind as the category, not the repeated league name', () => {
    expect(new Set(items.map((item) => item.category))).toEqual(
      new Set(['Preview', 'Story', 'Recap']),
    );
  });

  it('normalizes the publish time into an instant Date can round-trip', () => {
    // The source omits milliseconds; the domain schema wants a full instant.
    for (const item of items) {
      expect(item.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
      expect(new Date(item.publishedAt).toISOString()).toBe(item.publishedAt);
    }
  });

  it('drops an article with no link rather than rendering a dead row', () => {
    const orphan = normalizeEspnTeamNews({
      articles: [
        { id: 1, headline: 'Nowhere', published: '2026-12-10T07:04:40Z' },
        {
          id: 2,
          headline: 'Somewhere',
          published: '2026-12-10T07:04:40Z',
          links: { web: { href: 'https://example.test/a' } },
        },
      ],
    });

    expect(orphan.map((item) => item.headline)).toEqual(['Somewhere']);
  });

  it('drops an article whose publish time cannot be read', () => {
    // timeAgo subtracts from this; an unreadable date would read as "just
    // now" for ever rather than failing.
    const undated = normalizeEspnTeamNews({
      articles: [
        {
          id: 1,
          headline: 'Whenever',
          published: 'last Tuesday',
          links: { web: { href: 'https://example.test/a' } },
        },
      ],
    });

    expect(undated).toEqual([]);
  });
});
