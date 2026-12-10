import { espnInjuriesSchema } from '../src/data/espn/espnSchemas';
import { FEED_CACHE_TTL_MS, espnUrls, fetchEspn } from './_lib/espn';
import { badRequest, errorResponse, jsonResponse } from './_lib/respond';

export const config = { runtime: 'edge' };

/**
 * One team's injuries, cut out of the league-wide report.
 *
 * ESPN's team-scoped endpoint, `teams/{id}/injuries`, returns `{}`, so the
 * league report is the only source. It is about a megabyte, and 29/30 of
 * that is other people's bad news — so the filtering happens here and the
 * browser is sent only the group it asked for.
 *
 * A team with nobody injured is **absent** from the report rather than
 * present with an empty list, so "no group" is a real answer and is returned
 * as an empty group rather than as a 404.
 */
export default async function handler(request: Request): Promise<Response> {
  const teamId = new URL(request.url).searchParams.get('team');

  if (!teamId || !/^\d+$/.test(teamId)) {
    return badRequest('`team` is required and must be a numeric team id');
  }

  try {
    // Cached under one key for the whole league: the upstream response is the
    // same bytes whoever asked, so thirty teams share one fetch.
    const { data, cached } = await fetchEspn({
      key: 'injuries',
      url: espnUrls.injuries(),
      schema: espnInjuriesSchema,
      ttlMs: FEED_CACHE_TTL_MS,
    });

    const group = data.injuries.find((entry) => entry.id === teamId);

    return jsonResponse({ injuries: group ? [group] : [] }, cached);
  } catch (error) {
    return errorResponse(error);
  }
}
