import { espnByTeamStatsSchema } from '../src/data/espn/espnSchemas';
import { TEAM_CACHE_TTL_MS, espnUrls, fetchEspn } from './_lib/espn';
import { errorResponse, jsonResponse } from './_lib/respond';

export const config = { runtime: 'edge' };

/**
 * Season stats for the whole league, in one response.
 *
 * Not team-scoped, deliberately, and it takes no parameter. A league rank
 * means ranking all 30 teams against each other, so the client needs the
 * whole table however few rows it eventually shows — and one shared cache
 * key means thirty team pages cost one upstream fetch rather than thirty.
 *
 * The team-scoped endpoint that looks like it would do, `v3/.../teams/{id}
 * /statistics`, 404s.
 */
export default async function handler(): Promise<Response> {
  try {
    const { data, cached } = await fetchEspn({
      key: 'team-stats',
      url: espnUrls.teamStats(),
      schema: espnByTeamStatsSchema,
      ttlMs: TEAM_CACHE_TTL_MS,
    });
    return jsonResponse(data, cached);
  } catch (error) {
    return errorResponse(error);
  }
}
