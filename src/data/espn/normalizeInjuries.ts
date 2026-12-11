/**
 * ESPN league injuries -> Injury[], for one team.
 *
 * The payload is the whole league because the team-scoped endpoint returns
 * `{}`. Filtering happens here as well as at the proxy, so the result is the
 * same whichever one did it, and so the mock provider can hand over an
 * unfiltered payload without a second code path.
 */

import type { Injury } from '../types';
import type { EspnInjuries } from './espnSchemas';
import { injuryStatusOf } from '../injuries';

export { injuryStatusOf };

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
