/**
 * Injury status, shared by both providers.
 *
 * Lives here rather than in the ESPN normalizer because the mock fixtures
 * carry the same human labels — "Questionable", "Probable" — and should map
 * them the same way. One table means a label cannot read as Questionable
 * under mock and unknown under live data.
 */

import type { InjuryStatus } from './types';

/**
 * Only "Out" has ever appeared in an ESPN capture, while the design shows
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
