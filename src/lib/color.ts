/** Colour maths for keeping team-coloured surfaces readable. */

/** WCAG relative luminance. */
export function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);

  const linear = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );

  return (
    0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0)
  );
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  );
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function blendToBlack(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const mixed = [0, 2, 4]
    .map((i) => Math.round(parseInt(value.slice(i, i + 2), 16) * (1 - amount)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('');

  return `#${mixed}`;
}

function blendToWhite(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const mixed = [0, 2, 4]
    .map((i) => {
      const channel = parseInt(value.slice(i, i + 2), 16);
      return Math.round(channel + (255 - channel) * amount);
    })
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('');

  return `#${mixed}`;
}

const WHITE = '#ffffff';
const TARGET_CONTRAST = 4.5;

/** Mirrors --color-surface, the panel a bar is drawn on. */
const SURFACE = '#171b22';
/** WCAG 1.4.11, for a graphical object that carries meaning on its own. */
const SURFACE_CONTRAST = 3;

/**
 * Darkens a team colour just enough for white text to clear AA.
 *
 * Mid-tone NBA colours — Blazers red, Nets grey, Hornets teal — fail 4.5:1
 * against *both* white and near-black at the 10px bold the badge uses, so
 * picking a text colour is not sufficient. Shifting the background keeps the
 * team recognisable while making the abbreviation readable.
 */
export function badgeBackground(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;

  // Already readable: hand back the original rather than a re-cased copy.
  if (contrastRatio(hex, WHITE) >= TARGET_CONTRAST) return hex;

  for (let amount = 0.05; amount <= 0.7; amount += 0.05) {
    const candidate = blendToBlack(hex, amount);
    if (contrastRatio(candidate, WHITE) >= TARGET_CONTRAST) return candidate;
  }

  return blendToBlack(hex, 0.7);
}

/** Which of the two text colours a team-coloured surface takes. */
export type OnTeamTone = 'light' | 'dark';

/** Mirrors --color-bg, the dark end of the palette. */
const NEAR_BLACK = '#0e1116';

/**
 * WCAG 1.4.3 for large text — 18.66px bold and up, which the team name, the
 * tab labels and the back chevron all are.
 */
export const LARGE_TEXT_CONTRAST = 3;

/**
 * Whether text on a team-coloured surface should be light or dark.
 *
 * A tone, not a colour, so the two outcomes stay in `tokens.css` where every
 * other colour lives — the component picks a class and the stylesheet decides
 * what `light` and `dark` actually are.
 *
 * **This reaches 3:1, not 4.5:1, and cannot do better.** Six teams read better
 * with dark text, and three colours — Atlanta and Portland red `#E03A3E`, and
 * Brooklyn grey `#7A7A7A` — fail 4.5:1 against white *and* near-black, topping
 * out around 4.4 whichever way they go. No choice of text colour fixes that;
 * only changing the background would, and the background is the team's.
 *
 * So the rule the header has to keep is: **nothing smaller than large text
 * sits directly on the team colour.** The design already does this — the
 * record, rank and streak chips each sit on their own darker pill, and the
 * follow control has its own border — and the test below pins the 3:1 floor
 * for all 30 so a new team colour cannot quietly drop under it.
 */
export function onTeamColor(hex: string): OnTeamTone {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return 'light';

  return contrastRatio(hex, NEAR_BLACK) > contrastRatio(hex, WHITE) ? 'dark' : 'light';
}

/**
 * Lightens a team colour just enough to read as a bar against the panel.
 *
 * The mirror of badgeBackground: a bar carries no text, so the only thing it
 * has to clear is the surface behind it. The dark end of the league — the
 * Nets' black, Jazz navy, Cavaliers wine — is close enough to --color-surface
 * that a 6px bar in the raw colour is invisible.
 */
export function barColor(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;

  // Already visible: hand back the original rather than a re-cased copy.
  if (contrastRatio(hex, SURFACE) >= SURFACE_CONTRAST) return hex;

  for (let amount = 0.05; amount <= 0.9; amount += 0.05) {
    const candidate = blendToWhite(hex, amount);
    if (contrastRatio(candidate, SURFACE) >= SURFACE_CONTRAST) return candidate;
  }

  return blendToWhite(hex, 0.9);
}
