/**
 * ESPN league injuries -> Injury[], for one team.
 *
 * The payload is the whole league because the team-scoped endpoint returns
 * `{}`. Filtering happens here as well as at the proxy, so the result is the
 * same whichever one did it, and so the mock provider can hand over an
 * unfiltered payload without a second code path.
 */

import type { Injury, InjuryStatus } from '../types';
import type { EspnInjuries } from './espnSchemas';

/**
 * Only "Out" has ever appeared in a capture, while the design shows
 * Questionable and Probable, so the set is read as open: anything
 * unrecognised becomes `unknown` and keeps the source's own wording for the
 * badge. A label we cannot classify is still a label worth showing.
 */
export function injuryStatusOf(label: string | undefined): InjuryStatus {
  switch (label?.trim().toLowerCase()) {
    case 'out':
      return 'out';
    case 'questionable':
      return 'questionable';
    case 'probable':
      return 'probable';
    default:
      return 'unknown';
  }
}

/** What the badge reads when the source sent no status at all. */
const UNKNOWN_LABEL = 'Unknown';
/** What the row reads when the source named no body part. */
const UNSPECIFIED_INJURY = 'Undisclosed';

export function normalizeEspnInjuries(payload: EspnInjuries, teamId: string): Injury[] {
  // Absent, not empty, for a team with nobody injured — so "no group" and
  // "no injuries" are the same answer rather than one of them being a miss.
  const group = payload.injuries.find((entry) => entry.id === teamId);
  if (!group) return [];

  return group.injuries.map((item) => {
    const statusLabel = item.status?.trim() || UNKNOWN_LABEL;
    const position = item.athlete.position?.abbreviation;
    // "Sprain" under "Ankle". Absent on about a third of the captured rows,
    // which is why the row's second line is optional rather than assumed.
    const note = item.details?.detail;

    return {
      playerName: item.athlete.displayName,
      ...(position ? { position } : {}),
      injury: item.details?.type ?? UNSPECIFIED_INJURY,
      ...(note ? { note } : {}),
      status: injuryStatusOf(item.status),
      statusLabel,
    };
  });
}
