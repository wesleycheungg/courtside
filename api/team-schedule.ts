import { espnTeamScheduleSchema } from '../src/data/espn/espnSchemas';
import { TEAM_CACHE_TTL_MS, espnUrls, fetchEspn } from './_lib/espn';
import { badRequest, errorResponse, jsonResponse } from './_lib/respond';

export const config = { runtime: 'edge' };

/**
 * A team's whole season — results and fixtures in one response.
 *
 * Four things read this: the Form panel, the season trend chart, the
 * Schedule tab, and the header's streak chip. One request rather than four.
 */
export default async function handler(request: Request): Promise<Response> {
  const teamId = new URL(request.url).searchParams.get('team');

  if (!teamId || !/^\d+$/.test(teamId)) {
    return badRequest('`team` is required and must be a numeric team id');
  }

  try {
    const { data, cached } = await fetchEspn({
      key: `team-schedule:${teamId}`,
      url: espnUrls.teamSchedule(teamId),
      schema: espnTeamScheduleSchema,
      ttlMs: TEAM_CACHE_TTL_MS,
    });
    return jsonResponse(data, cached);
  } catch (error) {
    return errorResponse(error);
  }
}
