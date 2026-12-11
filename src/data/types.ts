/**
 * Domain types. These describe basketball, not any particular API.
 *
 * Nothing outside src/data/ should ever see a provider's wire format — providers
 * normalize into these types, so swapping mock for live data changes no UI code.
 */

export type LeagueId = 'nba';

export interface League {
  id: LeagueId;
  name: string;
  abbreviation: string;
}

export type ConferenceId = 'east' | 'west';

/** A team as referenced from a game — enough to render a row, no more. */
export interface TeamRef {
  id: string;
  name: string;
  /** Full club name, e.g. "Boston Celtics". */
  displayName: string;
  abbreviation: string;
  /** Hex color used for the logo bubble. Sourced per team, not from tokens. */
  color: string;
  logoUrl?: string;
  record?: string;
}

export type GameStatus = 'scheduled' | 'live' | 'final';

/** Period 1-4 are quarters; 5+ are overtimes. */
export interface Period {
  number: number;
  label: string;
  awayScore: number;
  homeScore: number;
}

/**
 * Status is a discriminated union rather than optional fields, so it is
 * impossible to represent "final but still has a game clock".
 */
export type GameState =
  | { status: 'scheduled'; tipoff: string }
  | { status: 'live'; periodNumber: number; periodLabel: string; clock: string }
  | { status: 'final'; wentToOvertime: boolean };

export interface Game {
  id: string;
  league: LeagueId;
  /** ISO 8601 UTC instant of scheduled tipoff. */
  startsAt: string;
  state: GameState;
  away: TeamRef;
  home: TeamRef;
  awayScore: number;
  homeScore: number;
}

export interface TeamStat {
  label: string;
  awayValue: string;
  homeValue: string;
  /** Normalized 0-1 share for the comparison bars. */
  awayShare: number;
}

/**
 * A pre-game context line — streak, last ten — shown beside the season
 * averages. Separate from `TeamStat` because "W5" and "8-1" are records, not
 * magnitudes: there is no share to split, so there is no bar to draw.
 */
export interface TeamFormLine {
  label: string;
  awayValue: string;
  homeValue: string;
}

export interface PlayerStatLine {
  playerId: string;
  name: string;
  position: string;
  /** As the source formats it; empty where the source omits it. */
  jerseyNumber: string;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  fieldGoalsMade: number;
  fieldGoalsAttempted: number;
  /**
   * The remaining counting stats, carried so the player rating can be computed
   * from a stat line alone. Required rather than optional: in a played box
   * score a zero is the truth — a player who stole nothing really did steal
   * nothing — unlike `plusMinus`, which is genuinely absent before a player
   * appears, or a jersey the source never sent.
   */
  freeThrowsMade: number;
  freeThrowsAttempted: number;
  steals: number;
  blocks: number;
  turnovers: number;
  /** Absent for a player who has not appeared yet. */
  plusMinus?: number;
}

export interface StatLeader {
  stat: 'points' | 'rebounds' | 'assists';
  away: PlayerStatLine;
  home: PlayerStatLine;
}

export interface BoxScore {
  away: PlayerStatLine[];
  home: PlayerStatLine[];
}

export interface GameDetail extends Game {
  periods: Period[];
  /** Played stats once the game tips off; season averages before it. */
  teamStats: TeamStat[];
  /** Pre-game only; empty for a live or finished game. */
  teamForm: TeamFormLine[];
  boxScore: BoxScore;
  topPerformers: PlayerStatLine[];
  statLeaders: StatLeader[];
}

/**
 * A team as its own page shows it: everything `TeamRef` carries, plus where
 * the team sits in its conference.
 *
 * Deliberately no `streak`. The header chip derives it from the schedule with
 * `calculateStreak`, for two reasons: the Form panel on the same screen is
 * reading those same games, so a derived streak cannot contradict the list
 * underneath it; and ESPN's own `streak` is a bare number whose sign
 * convention for a losing run has never been observed, Boston having been on
 * W4 at every capture. A field we cannot read confidently is worse than one
 * we compute.
 */
export interface Team extends TeamRef {
  conference: ConferenceId;
  /** Position in the conference, 1-15. Absent before the season has one. */
  conferenceRank?: number;
}

/**
 * One row of the Stats tab: a season measure with its standing in the league.
 *
 * `rank` already accounts for direction — for defensive rating and turnovers
 * a lower value earns a better rank — so 4th means the same good thing in
 * every row and nothing here records which way the stat ran. `outOf` is
 * carried rather than assumed to be 30, so the bar scales to the field it was
 * actually ranked against.
 */
export interface TeamStatLine {
  label: string;
  /** Formatted for display, like `StatTile.value` — "113.4", "36.5%". */
  value: string;
  /** Position in the league, 1 being best. */
  rank: number;
  /** How many teams were ranked. */
  outOf: number;
}

/**
 * How available a player is. `unknown` exists because the source's set is not
 * closed — only `Out` has ever been observed in a capture, while the design
 * shows Questionable and Probable — so an unfamiliar label is carried through
 * as itself rather than forced into a bucket it may not belong in.
 */
export type InjuryStatus = 'out' | 'questionable' | 'probable' | 'unknown';

export interface Injury {
  /**
   * No player id. The league injuries payload carries no `athlete.id`, so an
   * injury row names a player it cannot link to.
   */
  playerName: string;
  position?: string;
  /** The body part, e.g. "Ankle". */
  injury: string;
  /** The line under the name, e.g. "Game-time decision". */
  note?: string;
  status: InjuryStatus;
  /** Exactly as the source labelled it, so `unknown` still reads as something. */
  statusLabel: string;
}

export interface NewsItem {
  id: string;
  headline: string;
  /** The first league or topic category, where the source gives one. */
  category?: string;
  /** ISO 8601 UTC instant; `timeAgo` formats it at the edge. */
  publishedAt: string;
  thumbnailUrl?: string;
  /** The article itself, which lives on ESPN rather than here. */
  url: string;
}

/** A team's leader in one counting stat, as the Overview cards show it. */
export interface TeamLeader {
  stat: 'points' | 'rebounds' | 'assists';
  playerId: string;
  name: string;
  /** The season average, not a total. */
  value: number;
}

/**
 * One game on a team's schedule, already oriented to that team.
 *
 * Unlike `Game`, which is neutral and carries away and home, the team page is
 * always about one team — so the orientation is done once, in the normalizer,
 * rather than by every component asking "are we the home side?". `opponent` is
 * the other club and `teamScore` is ours.
 */
export interface TeamScheduleEntry {
  gameId: string;
  /** ISO 8601 UTC instant of scheduled tipoff. */
  startsAt: string;
  isHome: boolean;
  opponent: TeamRef;
  state: GameState;
  /**
   * Both absent until the game has been played. A game that has not tipped off
   * has no score, and 0 would be a claim rather than an absence.
   */
  teamScore?: number;
  opponentScore?: number;
  /** Where to watch, where the source names somewhere. */
  broadcast?: string;
}

export interface PlayEvent {
  id: string;
  periodNumber: number;
  clock: string;
  /** Absent on game-level events like "End of Game". */
  teamId?: string;
  description: string;
  isScoringPlay: boolean;
  awayScore: number;
  homeScore: number;
}

export interface Standing {
  rank: number;
  team: TeamRef;
  wins: number;
  losses: number;
  /** Win percentage, 0-1. Formatted at the edge, not here. */
  winPercent: number;
  /** Games behind the conference leader. 0 for the leader. */
  gamesBehind: number;
  streak: string;
}

export interface Conference {
  id: ConferenceId;
  name: string;
  standings: Standing[];
}

/**
 * One season-average tile. A list rather than fixed fields because providers
 * expose different stats, and the page just renders what it is given.
 */
export interface StatTile {
  label: string;
  value: string;
  /** League rank for this stat, where the provider reports one. */
  rank?: number;
}

/** A player's season averages. Percentages are 0-100, like ShootingSplit. */
export interface SeasonAverages {
  points: number;
  rebounds: number;
  assists: number;
  fieldGoalPercent: number;
}

/**
 * The pregame counterpart to PlayerStatLine: before tipoff there is no game to
 * report, so the box score shows who is available and how they have played.
 */
export interface RosterEntry {
  playerId: string;
  /** Full name; the table abbreviates it, as the box score does. */
  name: string;
  /** Position abbreviation, e.g. `G`. */
  position: string;
  /** As the source formats it; empty where the source omits it. */
  jerseyNumber: string;
  /**
   * As the source formats it, e.g. `6' 5"`; empty where it omits one, like
   * `jerseyNumber`. The team page's Roster tab shows it; the pre-game box
   * score does not.
   */
  height: string;
  /**
   * Absent rather than zero where the source omits it — nobody is 0 years
   * old, so a zero would be a claim and not a gap.
   */
  age?: number;
  /** Absent for a player who has not appeared this season. */
  seasonAverages?: SeasonAverages;
}

export interface ShootingSplit {
  label: string;
  made: number;
  attempted: number;
  /** 0-100. */
  percent: number;
}

export interface GameLogEntry {
  gameId: string;
  opponentAbbreviation: string;
  isHome: boolean;
  result: string;
  points: number;
  rebounds: number;
  assists: number;
  fieldGoalsMade: number;
  fieldGoalsAttempted: number;
}

export interface Player {
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  teamColor: string;
  position: string;
  jerseyNumber: string;
  /** As the source formats it, e.g. `6' 6"`. */
  height: string;
  age: number;
  seasonNumber: number;
  seasonAverages: StatTile[];
  shootingSplits: ShootingSplit[];
  gameLog: GameLogEntry[];
}
