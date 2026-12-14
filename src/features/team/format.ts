/**
 * Pure helpers shared by the team page's panels.
 *
 * Separate from the components partly because fast refresh wants a file to
 * export only components, and mostly because none of these needs a DOM to
 * be tested.
 */

/** 1st, 2nd, 3rd, 4th — a chip reads as a placing, not a number. */
export function ordinal(rank: number): string {
  const lastTwo = rank % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${String(rank)}th`;

  switch (rank % 10) {
    case 1:
      return `${String(rank)}st`;
    case 2:
      return `${String(rank)}nd`;
    case 3:
      return `${String(rank)}rd`;
    default:
      return `${String(rank)}th`;
  }
}

/** "+13" / "−8", with a true minus sign rather than a hyphen. */
export function formatMargin(margin: number): string {
  return `${margin > 0 ? '+' : '−'}${String(Math.abs(margin))}`;
}

/** "Jayson Tatum" -> "JT", for the crest on a leader card. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** "Jayson Tatum" -> "J. Tatum", as the box score abbreviates. */
export function abbreviateName(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;

  return `${parts[0]?.[0] ?? ''}. ${parts.slice(1).join(' ')}`;
}

/**
 * One sentence saying what the margin chart says.
 *
 * Not a description of the picture — "a bar chart of margins" helps nobody.
 * It carries the same facts a sighted reader takes from it: how many were
 * won, the best and worst nights, and the average.
 */
export function summarizeTrend(margins: { margin: number; opponent: string }[]): string {
  if (margins.length === 0) return 'No games played yet this season.';

  const wins = margins.filter((entry) => entry.margin > 0);
  const best = margins.reduce((a, b) => (b.margin > a.margin ? b : a));
  const worst = margins.reduce((a, b) => (b.margin < a.margin ? b : a));
  const average =
    margins.reduce((total, entry) => total + entry.margin, 0) / margins.length;

  return [
    `Point margin across ${String(margins.length)} games:`,
    `${String(wins.length)} won, ${String(margins.length - wins.length)} lost.`,
    `Best ${formatMargin(best.margin)} against ${best.opponent},`,
    `worst ${formatMargin(worst.margin)} against ${worst.opponent}.`,
    `Average ${average > 0 ? '+' : '−'}${Math.abs(average).toFixed(1)}.`,
  ].join(' ');
}
