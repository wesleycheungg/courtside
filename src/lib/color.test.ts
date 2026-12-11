import { describe, expect, it } from 'vitest';
import teamsFixture from '../data/mock/fixtures/teams.json';
import {
  LARGE_TEXT_CONTRAST,
  badgeBackground,
  barColor,
  contrastRatio,
  onTeamColor,
  relativeLuminance,
} from './color';

describe('relativeLuminance', () => {
  it('spans black to white', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
  });
});

describe('contrastRatio', () => {
  it('gives 21:1 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });

  it('is order independent', () => {
    expect(contrastRatio('#007A33', '#ffffff')).toBeCloseTo(
      contrastRatio('#ffffff', '#007A33'),
      5,
    );
  });
});

describe('badgeBackground', () => {
  /** Every NBA colour the fixtures use, including the awkward mid-tones. */
  const teamColors = [
    '#E03A3E', // Hawks / Blazers red — fails against both white and black raw
    '#007A33', // Celtics green
    '#7A7A7A', // Nets grey
    '#1D9099', // Hornets teal
    '#860038', // Cavaliers wine
    '#FDB927', // a bright gold, the hardest case
    '#0E2240', // Nuggets navy, already dark enough
  ];

  it('always reaches AA for white text', () => {
    for (const color of teamColors) {
      const adjusted = badgeBackground(color);
      expect(
        contrastRatio(adjusted, '#ffffff'),
        `${color} -> ${adjusted}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves an already-dark colour alone', () => {
    expect(badgeBackground('#0E2240')).toBe('#0E2240');
  });

  it('only ever darkens, so the team stays recognisable', () => {
    for (const color of teamColors) {
      expect(relativeLuminance(badgeBackground(color))).toBeLessThanOrEqual(
        relativeLuminance(color) + 1e-9,
      );
    }
  });

  it('passes through a value that is not a hex colour', () => {
    expect(badgeBackground('rebeccapurple')).toBe('rebeccapurple');
  });
});

describe('onTeamColor', () => {
  /**
   * Every colour in the league, read from the fixture rather than listed
   * here, so adding a team cannot quietly skip the contrast floor.
   */
  const leagueColors = (teamsFixture as { abbrev: string; colorHex: string }[]).map(
    (team) => ({ abbrev: team.abbrev, hex: `#${team.colorHex}` }),
  );

  const toneColor = { light: '#ffffff', dark: '#0e1116' } as const;

  it('covers the whole league', () => {
    expect(leagueColors).toHaveLength(30);
  });

  it('clears the large-text floor for every team', () => {
    for (const { abbrev, hex } of leagueColors) {
      const tone = onTeamColor(hex);
      expect(
        contrastRatio(hex, toneColor[tone]),
        `${abbrev} ${hex} -> ${tone}`,
      ).toBeGreaterThanOrEqual(LARGE_TEXT_CONTRAST);
    }
  });

  it('always picks the more readable of the two', () => {
    for (const { abbrev, hex } of leagueColors) {
      const tone = onTeamColor(hex);
      const chosen = contrastRatio(hex, toneColor[tone]);
      const rejected = contrastRatio(hex, toneColor[tone === 'light' ? 'dark' : 'light']);

      expect(chosen, `${abbrev} ${hex}`).toBeGreaterThanOrEqual(rejected);
    }
  });

  it('turns the text dark on the light end of the league', () => {
    expect(onTeamColor('#E56020')).toBe('dark'); // Suns orange
    expect(onTeamColor('#1D9099')).toBe('dark'); // Hornets teal
    expect(onTeamColor('#FDB927')).toBe('dark'); // a bright gold
  });

  it('keeps the text light on the dark end', () => {
    expect(onTeamColor('#007A33')).toBe('light'); // Celtics green, the design
    expect(onTeamColor('#0E2240')).toBe('light'); // Nuggets navy
    expect(onTeamColor('#000000')).toBe('light'); // Nets black
  });

  /**
   * Three colours cannot reach 4.5:1 against white or near-black, so no
   * choice of text colour makes small text on the raw team colour legible.
   * The header's answer is that small text never sits there — the chips have
   * their own pills. This records which teams force that rule, so if it is
   * ever relaxed the reason is still on file.
   */
  it('cannot reach the normal-text floor for three teams, whichever tone it picks', () => {
    const unreachable = leagueColors
      .filter(({ hex }) => {
        const best = Math.max(
          contrastRatio(hex, '#ffffff'),
          contrastRatio(hex, '#0e1116'),
        );
        return best < 4.5;
      })
      .map(({ abbrev }) => abbrev);

    expect(unreachable.sort()).toEqual(['ATL', 'BKN', 'POR']);
  });

  it('assumes light text for a value that is not a hex colour', () => {
    expect(onTeamColor('rebeccapurple')).toBe('light');
  });
});

describe('barColor', () => {
  const surface = '#171b22';

  /** The dark end of the league, where a raw bar vanishes into the panel. */
  const darkTeamColors = [
    '#000000', // Nets black, the worst case
    '#0E2240', // Nuggets navy
    '#002B5C', // Jazz navy
    '#1D428A', // Warriors royal
    '#860038', // Cavaliers wine
  ];

  it('always clears 3:1 against the surface', () => {
    for (const color of [...darkTeamColors, '#007AC1', '#FDB927']) {
      const adjusted = barColor(color);
      expect(
        contrastRatio(adjusted, surface),
        `${color} -> ${adjusted}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('leaves an already-visible colour alone', () => {
    expect(barColor('#007AC1')).toBe('#007AC1');
    expect(barColor('#FDB927')).toBe('#FDB927');
  });

  it('only ever lightens, so the team stays recognisable', () => {
    for (const color of darkTeamColors) {
      expect(relativeLuminance(barColor(color))).toBeGreaterThanOrEqual(
        relativeLuminance(color) - 1e-9,
      );
    }
  });

  it('passes through a value that is not a hex colour', () => {
    expect(barColor('rebeccapurple')).toBe('rebeccapurple');
  });
});
