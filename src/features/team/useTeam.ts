/**
 * Queries behind the team page.
 *
 * One per tab, and each tab's data is only fetched once that tab is opened.
 * Overview is the exception: it reads the schedule, the roster and the
 * standings, because the form list, the trend chart, the leader cards and
 * the standings snippet are all on it.
 *
 * Keeping them separate is what makes a failure local. A dead news feed
 * leaves the rest of the page working, which is an acceptance criterion
 * rather than a nicety.
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useDataProvider } from '../../data/ProviderContext';
import type {
  Conference,
  Injury,
  NewsItem,
  RosterEntry,
  Team,
  TeamScheduleEntry,
  TeamStatLine,
} from '../../data/types';

/** A team's season figures move only when one of its games finishes. */
const TEAM_STALE_MS = 5 * 60_000;

export function useTeam(teamId: string): UseQueryResult<Team, Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['team', teamId],
    queryFn: () => provider.getTeam(teamId),
    staleTime: TEAM_STALE_MS,
  });
}

export function useTeamSchedule(
  teamId: string,
): UseQueryResult<TeamScheduleEntry[], Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['team-schedule', teamId],
    queryFn: () => provider.getTeamSchedule(teamId),
    staleTime: TEAM_STALE_MS,
  });
}

export function useTeamRoster(
  teamId: string,
  options: { enabled: boolean },
): UseQueryResult<RosterEntry[], Error> {
  const provider = useDataProvider();

  return useQuery({
    // The same key the pre-game box score uses, so a visitor arriving from
    // a game page already has it.
    queryKey: ['roster', teamId],
    queryFn: () => provider.getTeamRoster(teamId),
    enabled: options.enabled,
    staleTime: TEAM_STALE_MS,
  });
}

export function useTeamStats(
  teamId: string,
  options: { enabled: boolean },
): UseQueryResult<TeamStatLine[], Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['team-stats', teamId],
    queryFn: () => provider.getTeamStats(teamId),
    enabled: options.enabled,
    staleTime: TEAM_STALE_MS,
  });
}

export function useTeamInjuries(
  teamId: string,
  options: { enabled: boolean },
): UseQueryResult<Injury[], Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['team-injuries', teamId],
    queryFn: () => provider.getTeamInjuries(teamId),
    enabled: options.enabled,
    staleTime: TEAM_STALE_MS,
  });
}

export function useTeamNews(
  teamId: string,
  options: { enabled: boolean },
): UseQueryResult<NewsItem[], Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['team-news', teamId],
    queryFn: () => provider.getTeamNews(teamId),
    enabled: options.enabled,
    staleTime: TEAM_STALE_MS,
  });
}

/**
 * The standings, for the Overview snippet.
 *
 * Shares a query key with the Standings screen, so arriving from there costs
 * nothing and the two can never show a different table.
 */
export function useStandingsForTeam(options: {
  enabled: boolean;
}): UseQueryResult<Conference[], Error> {
  const provider = useDataProvider();

  return useQuery({
    queryKey: ['standings'],
    queryFn: () => provider.getStandings(),
    enabled: options.enabled,
    staleTime: TEAM_STALE_MS,
  });
}
