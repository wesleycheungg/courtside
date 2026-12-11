/**
 * The schemas under contract.
 *
 * One entry per ESPN endpoint the proxy calls. Adding an endpoint to `api/`
 * means adding it here too, which is the point: the snapshot test fails on an
 * endpoint with no committed snapshot, so a new upstream dependency cannot
 * arrive unwatched.
 */

import {
  espnAthleteSchema,
  espnByTeamStatsSchema,
  espnGameLogSchema,
  espnInjuriesSchema,
  espnNewsSchema,
  espnRosterSchema,
  espnScoreboardSchema,
  espnStandingsSchema,
  espnSummarySchema,
  espnTeamDetailSchema,
  espnTeamScheduleSchema,
  espnTeamsSchema,
} from '../src/data/espn/espnSchemas';

export const contractSchemas = {
  athlete: espnAthleteSchema,
  gamelog: espnGameLogSchema,
  roster: espnRosterSchema,
  scoreboard: espnScoreboardSchema,
  standings: espnStandingsSchema,
  summary: espnSummarySchema,
  teams: espnTeamsSchema,
  // The team page (M10).
  injuries: espnInjuriesSchema,
  team: espnTeamDetailSchema,
  teamNews: espnNewsSchema,
  teamSchedule: espnTeamScheduleSchema,
  teamStats: espnByTeamStatsSchema,
};

export type ContractSchemaName = keyof typeof contractSchemas;

export const contractSchemaNames = Object.keys(contractSchemas).sort() as [
  ContractSchemaName,
  ...ContractSchemaName[],
];
