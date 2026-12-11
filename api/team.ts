import { espnTeamDetailSchema } from '../src/data/espn/espnSchemas';
import { TEAM_CACHE_TTL_MS, espnUrls, fetchEspn } from './_lib/espn';
import { badRequest, errorResponse, jsonResponse } from './_lib/respond';

export const config = { runtime: 'edge' };

/**
 * One team's identity and record, for the team page header.
 *
 * The conference and the position in it are not here: `standingSummary` is
 * the division standing, so the client joins against `/api/standings` for
 * what the header chip actually claims.
 */
export default async function handler(request: Request): Promise<Response> {
  const teamId = new URL(request.url).searchParams.get('team');

  if (!teamId || !/^\d+$/.test(teamId)) {
    return badRequest('`team` is required and must be a numeric team id');
  }

  try {
    const { data, cached } = await fetchEspn({
      key: `team:${teamId}`,
      url: espnUrls.team(teamId),
      schema: espnTeamDetailSchema,
      ttlMs: TEAM_CACHE_TTL_MS,
    });
    return jsonResponse(data, cached);
  } catch (error) {
    return errorResponse(error);
  }
}
