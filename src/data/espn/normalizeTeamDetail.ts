/**
 * ESPN single team -> Team.
 *
 * The conference and the position in it come from the standings rather than
 * from this endpoint. `standingSummary` reads "2nd in Atlantic Division" —
 * a division, which is not what the header chip claims — and `team.groups`
 * identifies the conference only by an opaque parent id. The standings are
 * already normalized, already tested, and already name their conferences, so
 * joining against them is both less guesswork and one fewer thing to keep
 * right when ESPN renumbers a group.
 */

import type { Conference, Team } from '../types';
import { normalizeEspnTeam } from './normalizeEspn';
import type { EspnTeamDetail } from './espnSchemas';

/** The overall W-L, ignoring the home and road splits beside it. */
export function overallRecordSummary(detail: EspnTeamDetail): string | undefined {
  return detail.team.record?.items?.find((item) => item.type === 'total')?.summary;
}

/** Where a team sits in its conference, from the normalized standings. */
export function conferencePlacing(
  teamId: string,
  conferences: Conference[],
): { conference: Conference['id']; rank: number } | undefined {
  for (const conference of conferences) {
    const row = conference.standings.find((standing) => standing.team.id === teamId);
    if (row) return { conference: conference.id, rank: row.rank };
  }

  return undefined;
}

/**
 * The default when the standings do not list the team. East is a guess, so it
 * is only ever reached for a team the standings have never heard of — which
 * in practice means a payload we would rather render plainly than reject.
 */
const FALLBACK_CONFERENCE = 'east' as const;

export function normalizeEspnTeamDetail(
  detail: EspnTeamDetail,
  conferences: Conference[],
): Team {
  const base = normalizeEspnTeam(detail.team, overallRecordSummary(detail));
  const placing = conferencePlacing(detail.team.id, conferences);

  // The detail endpoint sends `logos[]`; the teams endpoint sends `logo`.
  const logoUrl =
    base.logoUrl ??
    detail.team.logos?.find((logo) => logo.rel?.includes('default'))?.href ??
    detail.team.logos?.[0]?.href;

  return {
    ...base,
    ...(logoUrl ? { logoUrl } : {}),
    conference: placing?.conference ?? FALLBACK_CONFERENCE,
    ...(placing ? { conferenceRank: placing.rank } : {}),
  };
}
