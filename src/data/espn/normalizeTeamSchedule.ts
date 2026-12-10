/**
 * ESPN team schedule -> TeamScheduleEntry[].
 *
 * One endpoint feeds four things: the Form panel, the season trend chart, the
 * Schedule tab, and the header's streak chip. Orientation happens here, once —
 * every entry comes out already expressed as "us and them" rather than "home
 * and away", so nothing downstream has to work out which side we were.
 */

import type { GameState, TeamRef, TeamScheduleEntry } from '../types';
import { normalizeEspnState, normalizeEspnTeam } from './normalizeEspn';
import type { EspnBroadcast, EspnScheduleEvent, EspnTeam } from './espnSchemas';

/**
 * What to put in the "time / TV" column. ESPN lists TV, Streaming and Radio
 * together and a game can have any combination — the captured upcoming game
 * has streaming and radio but no TV at all — so this picks by kind rather
 * than taking the first, and a radio-only listing is not a way to watch.
 */
const WATCHABLE = ['TV', 'Streaming'];

export function pickBroadcast(broadcasts: EspnBroadcast[]): string | undefined {
  for (const kind of WATCHABLE) {
    const match = broadcasts.find((entry) => entry.type?.shortName === kind);
    if (match?.media?.shortName) return match.media.shortName;
  }

  return undefined;
}

/**
 * One event, oriented to `teamId`. Null when the event does not involve the
 * team or is missing a side — a schedule we cannot orient is not a schedule
 * we should guess at.
 */
export function normalizeScheduleEvent(
  event: EspnScheduleEvent,
  teamId: string,
  teams: ReadonlyMap<string, EspnTeam>,
): TeamScheduleEntry | null {
  const competition = event.competitions[0];
  if (!competition) return null;

  const us = competition.competitors.find((side) => side.team.id === teamId);
  const them = competition.competitors.find((side) => side.team.id !== teamId);
  if (!us || !them) return null;

  // The schedule's own team object carries no colour, so the teams endpoint
  // is preferred where it has the opponent and the schedule is the fallback.
  const opponent: TeamRef = normalizeEspnTeam(teams.get(them.team.id) ?? them.team);

  const state: GameState = normalizeEspnState(
    competition.status.type.state,
    // Period decides only whether a final went to overtime.
    competition.status.period ?? 0,
    competition.status.displayClock ?? '',
    new Date(event.date).toISOString(),
  );

  // Both scores or neither. A played game that reports only one side is not a
  // result we can show, and half a scoreline reads as a broken one.
  const scored =
    us.score?.value !== undefined && them.score?.value !== undefined
      ? { teamScore: us.score.value, opponentScore: them.score.value }
      : {};

  const broadcast = pickBroadcast(competition.broadcasts ?? []);

  return {
    gameId: event.id,
    startsAt: new Date(event.date).toISOString(),
    isHome: us.homeAway === 'home',
    opponent,
    state,
    ...scored,
    ...(broadcast ? { broadcast } : {}),
  };
}

export function normalizeEspnTeamSchedule(
  schedule: { team: { id: string }; events: EspnScheduleEvent[] },
  teams: ReadonlyMap<string, EspnTeam>,
): TeamScheduleEntry[] {
  return schedule.events.flatMap((event) => {
    const entry = normalizeScheduleEvent(event, schedule.team.id, teams);
    return entry ? [entry] : [];
  });
}
