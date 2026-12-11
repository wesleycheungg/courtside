/**
 * Live data, via our own proxy.
 *
 * This never names an ESPN host — it only ever calls `/api/*`. That is what
 * makes the "browser never calls ESPN directly" rule structural rather than a
 * convention someone has to remember.
 */

import type { DataProvider } from '../provider';
import type {
  Conference,
  Game,
  GameDetail,
  Injury,
  NewsItem,
  PlayEvent,
  Player,
  RosterEntry,
  Team,
  TeamScheduleEntry,
  TeamStatLine,
} from '../types';
import { z } from 'zod';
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
  type EspnTeam,
} from './espnSchemas';
import { normalizeEspnAthlete } from './normalizeAthlete';
import { normalizeEspnRoster } from './normalizeRoster';
import { normalizeEspnInjuries } from './normalizeInjuries';
import { normalizeEspnTeamDetail } from './normalizeTeamDetail';
import { normalizeEspnTeamNews } from './normalizeTeamNews';
import { normalizeEspnTeamSchedule } from './normalizeTeamSchedule';
import { normalizeEspnTeamStats } from './normalizeTeamStats';
import {
  normalizeEspnScoreboard,
  normalizeEspnStandings,
  teamsById,
} from './normalizeEspn';
import { normalizeEspnPlays, normalizeEspnSummary } from './normalizeSummary';
import { parseOrThrow } from '../schemas';

/** YYYY-MM-DD -> YYYYMMDD, which is what the scoreboard endpoint wants. */
export function toEspnDate(date: string): string {
  return date.replaceAll('-', '');
}

interface ProxyErrorBody {
  error?: string;
  message?: string;
  issues?: string[];
}

async function getJson<T>(
  path: string,
  schema: Parameters<typeof parseOrThrow<T>>[0],
): Promise<T> {
  const response = await fetch(path, { headers: { accept: 'application/json' } });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ProxyErrorBody;
    const detail = body.issues?.length ? ` (${body.issues.join('; ')})` : '';
    throw new Error(
      body.message ? `${body.message}${detail}` : `Request to ${path} failed`,
    );
  }

  return parseOrThrow(schema, await response.json(), path);
}

export interface EspnProviderOptions {
  /** Overridden in tests; defaults to this origin's proxy. */
  baseUrl?: string;
}

export function createEspnProvider({
  baseUrl = '/api',
}: EspnProviderOptions = {}): DataProvider {
  // Team branding is stable for a season, so it is fetched once per page load
  // and shared by every standings call.
  let teamCache: Promise<Map<string, EspnTeam>> | null = null;

  function loadTeams(): Promise<Map<string, EspnTeam>> {
    teamCache ??= getJson(`${baseUrl}/teams`, espnTeamsSchema)
      .then(teamsById)
      .catch((error: unknown) => {
        // Let the next call retry rather than caching a failure forever.
        teamCache = null;
        throw error;
      });
    return teamCache;
  }

  return {
    name: 'espn',

    async getGames(date: string): Promise<Game[]> {
      const scoreboard = await getJson(
        `${baseUrl}/scoreboard?dates=${toEspnDate(date)}`,
        espnScoreboardSchema,
      );
      return normalizeEspnScoreboard(scoreboard);
    },

    async getStandings(): Promise<Conference[]> {
      const [standings, teams] = await Promise.all([
        getJson(`${baseUrl}/standings`, espnStandingsSchema),
        loadTeams(),
      ]);
      return normalizeEspnStandings(standings, teams);
    },

    async getGame(id: string): Promise<GameDetail> {
      const summary = await getJson(`${baseUrl}/summary?event=${id}`, espnSummarySchema);
      return normalizeEspnSummary(summary);
    },

    async getPlayByPlay(id: string): Promise<PlayEvent[]> {
      const summary = await getJson(`${baseUrl}/summary?event=${id}`, espnSummarySchema);
      return normalizeEspnPlays(summary);
    },

    async getTeamRoster(teamId: string): Promise<RosterEntry[]> {
      const roster = await getJson(`${baseUrl}/roster?team=${teamId}`, espnRosterSchema);
      return normalizeEspnRoster(roster);
    },

    async getPlayer(id: string): Promise<Player> {
      const { athlete, gamelog } = await getJson(
        `${baseUrl}/player?id=${id}`,
        z.object({ athlete: espnAthleteSchema, gamelog: espnGameLogSchema }),
      );
      return normalizeEspnAthlete(athlete, gamelog);
    },

    async getTeam(teamId: string): Promise<Team> {
      // The conference and the place in it come from the standings: this
      // endpoint's `standingSummary` is the division one.
      const [detail, conferences] = await Promise.all([
        getJson(`${baseUrl}/team?team=${teamId}`, espnTeamDetailSchema),
        this.getStandings(),
      ]);
      return normalizeEspnTeamDetail(detail, conferences);
    },

    async getTeamSchedule(teamId: string): Promise<TeamScheduleEntry[]> {
      // The schedule carries no team colours, so the teams endpoint is
      // joined in — the same cache the standings already use.
      const [schedule, teams] = await Promise.all([
        getJson(`${baseUrl}/team-schedule?team=${teamId}`, espnTeamScheduleSchema),
        loadTeams(),
      ]);
      return normalizeEspnTeamSchedule(schedule, teams);
    },

    async getTeamStats(teamId: string): Promise<TeamStatLine[]> {
      // Deliberately unscoped: a league rank is taken against all 30 teams,
      // and the proxy serves every team page from one cached response.
      const league = await getJson(`${baseUrl}/team-stats`, espnByTeamStatsSchema);
      return normalizeEspnTeamStats(league, teamId);
    },

    async getTeamInjuries(teamId: string): Promise<Injury[]> {
      // Already filtered to this team at the proxy; the normalizer filters
      // again so it does not matter which side did it.
      const report = await getJson(
        `${baseUrl}/team-injuries?team=${teamId}`,
        espnInjuriesSchema,
      );
      return normalizeEspnInjuries(report, teamId);
    },

    async getTeamNews(teamId: string): Promise<NewsItem[]> {
      const news = await getJson(`${baseUrl}/team-news?team=${teamId}`, espnNewsSchema);
      return normalizeEspnTeamNews(news);
    },
  };
}
