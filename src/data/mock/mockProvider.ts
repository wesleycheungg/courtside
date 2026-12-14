/**
 * The default provider: typed fixtures, no network.
 *
 * It runs fixtures through the same normalization the live provider will use, so
 * the normalizer is genuinely exercised rather than bypassed, and it carries one
 * simulated game that advances with the clock.
 */

import type { Clock } from '../clock';
import type {
  BoxScore,
  Conference,
  Game,
  GameDetail,
  Injury,
  NewsItem,
  PlayEvent,
  Player,
  PlayerStatLine,
  RosterEntry,
  Team,
  TeamFormLine,
  TeamScheduleEntry,
  TeamStat,
  TeamStatLine,
} from '../types';
import { pickStatLeaders } from '../statLeaders';
import type { DataProvider } from '../provider';
import {
  normalizeConference,
  normalizeGame,
  normalizeRoster,
  normalizeTeam,
  periodLabel,
} from './normalize';
import type {
  WireGame,
  WireRosters,
  WireStandings,
  WireTeam,
  WireTeamInjuries,
  WireTeamNews,
  WireTeamSchedules,
  WireTeamStats,
} from './wire';
import { injuryStatusOf } from '../injuries';
import {
  SIM_GAME_ID,
  applyDetailSnapshot,
  applySnapshot,
  simSnapshotAt,
} from './simGame';

import teamsFixture from './fixtures/teams.json';
import gamesFixture from './fixtures/games.json';
import standingsFixture from './fixtures/standings.json';
import detailsFixture from './fixtures/details.json';
import playsFixture from './fixtures/plays.json';
import playersFixture from './fixtures/players.json';
import rostersFixture from './fixtures/rosters.json';
import teamSchedulesFixture from './fixtures/teamSchedules.json';
import teamStatsFixture from './fixtures/teamStats.json';
import teamInjuriesFixture from './fixtures/teamInjuries.json';
import teamNewsFixture from './fixtures/teamNews.json';

interface DetailFixture {
  teamStats: TeamStat[];
  /** Pre-game only, so the played fixtures leave it out entirely. */
  teamForm?: TeamFormLine[];
  boxScore: BoxScore;
  topPerformerIds: string[];
}

const teams = teamsFixture as WireTeam[];
const teamsById: ReadonlyMap<string, WireTeam> = new Map(teams.map((t) => [t.teamId, t]));
const staticGames = gamesFixture as WireGame[];
const details = detailsFixture as Record<string, DetailFixture>;
const plays = playsFixture as Record<string, PlayEvent[]>;
const players = playersFixture as Player[];
const rosters = rostersFixture as WireRosters;
const teamSchedules = teamSchedulesFixture as WireTeamSchedules;
const teamStats = teamStatsFixture as WireTeamStats;
const teamInjuries = teamInjuriesFixture as WireTeamInjuries;
const teamNews = teamNewsFixture as WireTeamNews;

/** The simulated game's static half; its score and state come from the clock. */
const SIM_WIRE: WireGame = {
  gameId: SIM_GAME_ID,
  league: 'nba',
  tipoffUtc: '23:15:00',
  statusCode: 'in',
  awayTeamId: 'nyk',
  homeTeamId: 'bos',
  awayRecord: { wins: 4, losses: 3 },
  homeRecord: { wins: 5, losses: 2 },
  linescores: [],
};

function toDateKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

/** Mock data is not date-specific — every date returns the same slate, dated to
 *  the day being asked for. Real date filtering arrives with the feed in M2. */
function buildGames(date: string, clock: Clock): Game[] {
  const simGame = applySnapshot(
    normalizeGame(SIM_WIRE, date, teamsById),
    simSnapshotAt(clock.now()),
  );
  const rest = staticGames.map((wire) => normalizeGame(wire, date, teamsById));
  return [simGame, ...rest];
}

function findStatLine(
  detail: DetailFixture,
  playerId: string,
): PlayerStatLine | undefined {
  return [...detail.boxScore.away, ...detail.boxScore.home].find(
    (line) => line.playerId === playerId,
  );
}

function buildDetail(game: Game, clock: Clock): GameDetail {
  const fixture = details[game.id];
  if (!fixture) throw new Error(`No detail fixture for game ${game.id}`);

  const topPerformers = fixture.topPerformerIds
    .map((id) => findStatLine(fixture, id))
    .filter((line): line is PlayerStatLine => line !== undefined);

  const base: GameDetail = {
    ...game,
    periods: [],
    teamStats: fixture.teamStats,
    teamForm: fixture.teamForm ?? [],
    boxScore: fixture.boxScore,
    topPerformers,
    statLeaders: pickStatLeaders(fixture.boxScore),
  };

  if (game.id === SIM_GAME_ID) {
    return applyDetailSnapshot(base, simSnapshotAt(clock.now()));
  }

  const wire = staticGames.find((candidate) => candidate.gameId === game.id);
  return {
    ...base,
    periods: (wire?.linescores ?? []).map((line) => ({
      number: line.period,
      label: periodLabel(line.period),
      awayScore: line.away,
      homeScore: line.home,
    })),
  };
}

/* ── team page ────────────────────────────────────────────────────────────── */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Where a team sits in its conference, read off the same standings fixture
 * the Standings screen shows. Deriving it rather than storing it means the
 * header chip and the standings snippet cannot disagree.
 */
function conferencePlacing(teamId: string): {
  conference: 'east' | 'west';
  rank: number;
} {
  const wire = standingsFixture as WireStandings;

  for (const id of ['east', 'west'] as const) {
    const conference = normalizeConference(
      id,
      id === 'east' ? 'Eastern Conference' : 'Western Conference',
      wire[id],
      teamsById,
    );
    const row = conference.standings.find((standing) => standing.team.id === teamId);
    if (row) return { conference: id, rank: row.rank };
  }

  // Every team in teams.json is in the standings, so this is unreachable in
  // practice — but a default beats a throw for a header chip.
  return { conference: 'east', rank: 0 };
}

function buildTeam(teamId: string): Team {
  const wire = teamsById.get(teamId);
  // Loud, like getGame and getPlayer: an unknown team id is a broken link,
  // not an empty page.
  if (!wire) throw new Error(`Unknown team: ${teamId}`);

  const placing = conferencePlacing(teamId);
  const wireStandings = standingsFixture as WireStandings;
  const row = [...wireStandings.east, ...wireStandings.west].find(
    (entry) => entry.teamId === teamId,
  );

  return {
    ...normalizeTeam(wire, row ? { wins: row.wins, losses: row.losses } : undefined),
    conference: placing.conference,
    ...(placing.rank > 0 ? { conferenceRank: placing.rank } : {}),
  };
}

function buildSchedule(teamId: string, clock: Clock): TeamScheduleEntry[] {
  const games = teamSchedules[teamId];
  // Empty rather than a throw: every team has a page, but only the ones the
  // design covers have a hand-written season behind them.
  if (!games) return [];

  const today = clock.now();

  return games.flatMap((game) => {
    const opponent = teamsById.get(game.opponentTeamId);
    if (!opponent) return [];

    const date = new Date(today + game.dayOffset * DAY_MS);
    const startsAt = `${toDateKey(date.getTime())}T${game.tipoffUtc}.000Z`;
    const played = game.teamScore !== undefined && game.opponentScore !== undefined;

    return [
      {
        gameId: game.gameId,
        startsAt,
        isHome: game.isHome,
        opponent: normalizeTeam(opponent),
        state: played
          ? ({ status: 'final', wentToOvertime: false } as const)
          : ({ status: 'scheduled', tipoff: startsAt } as const),
        ...(played
          ? { teamScore: game.teamScore, opponentScore: game.opponentScore }
          : {}),
        ...(game.broadcast ? { broadcast: game.broadcast } : {}),
      },
    ];
  });
}

export interface MockProviderOptions {
  clock: Clock;
}

export function createMockProvider({ clock }: MockProviderOptions): DataProvider {
  return {
    name: 'mock',

    async getGames(date: string): Promise<Game[]> {
      return buildGames(date, clock);
    },

    async getGame(id: string): Promise<GameDetail> {
      const game = buildGames(toDateKey(clock.now()), clock).find(
        (candidate) => candidate.id === id,
      );
      if (!game) throw new Error(`Unknown game: ${id}`);
      return buildDetail(game, clock);
    },

    async getStandings(): Promise<Conference[]> {
      const wire = standingsFixture as WireStandings;
      return [
        normalizeConference('east', 'Eastern Conference', wire.east, teamsById),
        normalizeConference('west', 'Western Conference', wire.west, teamsById),
      ];
    },

    async getPlayer(id: string): Promise<Player> {
      const player = players.find((candidate) => candidate.id === id);
      if (!player) throw new Error(`Unknown player: ${id}`);
      return player;
    },

    async getTeamRoster(teamId: string): Promise<RosterEntry[]> {
      // Loud only for a team that does not exist, like getGame and
      // getPlayer. A *known* team with no roster fixture is now an ordinary
      // case rather than a gap: every team in the league has a page, and
      // only the few the design covers have a written squad. Throwing here
      // put "No roster fixture for team nyk" on screen where the Roster tab
      // should simply have said it has none.
      //
      // The gap this used to guard — a scheduled game whose team has no
      // roster — is covered by a fixture-integrity test instead, which
      // catches it in CI rather than in front of a reader.
      if (!teamsById.has(teamId)) throw new Error(`Unknown team: ${teamId}`);

      const wire = rosters[teamId];
      return wire ? normalizeRoster(wire) : [];
    },

    async getTeam(teamId: string): Promise<Team> {
      return buildTeam(teamId);
    },

    async getTeamSchedule(teamId: string): Promise<TeamScheduleEntry[]> {
      return buildSchedule(teamId, clock);
    },

    async getTeamStats(teamId: string): Promise<TeamStatLine[]> {
      // Thirty teams in the league, which is what a rank is taken against.
      return (teamStats[teamId] ?? []).map((stat) => ({ ...stat, outOf: 30 }));
    },

    async getTeamInjuries(teamId: string): Promise<Injury[]> {
      return (teamInjuries[teamId] ?? []).map((injury) => ({
        ...injury,
        // Derived from the label, exactly as the ESPN normalizer does, so a
        // "Questionable" reads the same under either provider.
        status: injuryStatusOf(injury.statusLabel),
      }));
    },

    async getTeamNews(teamId: string): Promise<NewsItem[]> {
      const now = clock.now();
      return (teamNews[teamId] ?? []).map((item) => ({
        id: item.id,
        headline: item.headline,
        category: item.category,
        // Relative to the injected clock, so "3h ago" stays true whenever
        // the fixture is read and a screenshot never dates itself.
        publishedAt: new Date(now - item.hoursAgo * 60 * 60 * 1000).toISOString(),
        ...(item.thumbnailUrl ? { thumbnailUrl: item.thumbnailUrl } : {}),
        url: item.url,
      }));
    },

    async getPlayByPlay(id: string): Promise<PlayEvent[]> {
      return plays[id] ?? [];
    },
  };
}
