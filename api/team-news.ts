import { espnNewsSchema } from '../src/data/espn/espnSchemas';
import { FEED_CACHE_TTL_MS, espnUrls, fetchEspn } from './_lib/espn';
import { badRequest, errorResponse, jsonResponse } from './_lib/respond';

export const config = { runtime: 'edge' };

/** Recent articles mentioning a team, for the News tab. */
export default async function handler(request: Request): Promise<Response> {
  const teamId = new URL(request.url).searchParams.get('team');

  if (!teamId || !/^\d+$/.test(teamId)) {
    return badRequest('`team` is required and must be a numeric team id');
  }

  try {
    const { data, cached } = await fetchEspn({
      key: `team-news:${teamId}`,
      url: espnUrls.teamNews(teamId),
      schema: espnNewsSchema,
      ttlMs: FEED_CACHE_TTL_MS,
    });
    return jsonResponse(data, cached);
  } catch (error) {
    return errorResponse(error);
  }
}
