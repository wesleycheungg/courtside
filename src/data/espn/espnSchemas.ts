/**
 * Zod schemas for ESPN's unofficial endpoints.
 *
 * Written against real responses captured in ./fixtures — see that folder's
 * README for the shapes that are not obvious. These run at the proxy boundary,
 * so a shape change upstream produces a logged field path instead of an
 * undefined deep in a component.
 *
 * Deliberately permissive about fields we do not read: ESPN adds keys often,
 * and failing on an unknown key would turn every upstream addition into an
 * outage. Fields we *do* read are strict.
 */

import { z } from 'zod';

/** ESPN sends hex without a leading '#', and occasionally omits it entirely. */
const hexColor = z.string().regex(/^[0-9a-fA-F]{6}$/);

export const espnStatusSchema = z.object({
  // The scoreboard sends both; the summary header sends neither, carrying only
  // `type`. The normalizer derives the period from the line scores instead.
  period: z.number().int().nonnegative().optional(),
  displayClock: z.string().optional(),
  type: z.object({
    // The one field we branch on. Everything else about an in-progress game's
    // status block is unobserved, so nothing else here is constrained.
    state: z.enum(['pre', 'in', 'post']),
    completed: z.boolean(),
    description: z.string().optional(),
    detail: z.string().optional(),
    shortDetail: z.string().optional(),
  }),
});

export const espnTeamSchema = z.object({
  id: z.string(),
  abbreviation: z.string(),
  displayName: z.string(),
  shortDisplayName: z.string().optional(),
  name: z.string().optional(),
  location: z.string().optional(),
  color: hexColor.optional(),
  alternateColor: hexColor.optional(),
  logo: z.string().optional(),
});

/**
 * The same concept in two shapes: the scoreboard sends `{ value, period }`
 * while the summary header sends `{ displayValue }` only. Read both through
 * `lineScoreValue` rather than touching either field directly.
 */
export const espnLineScoreSchema = z.object({
  value: z.number().optional(),
  displayValue: z.string().optional(),
  period: z.number().int().positive().optional(),
});

export const espnRecordSchema = z.object({
  type: z.string(),
  summary: z.string(),
});

export const espnCompetitorSchema = z.object({
  id: z.string(),
  homeAway: z.enum(['home', 'away']),
  winner: z.boolean().optional(),
  // A string on the wire: "117", and "0" before tip-off.
  score: z.string().optional(),
  team: espnTeamSchema,
  // Absent entirely on a scheduled game.
  linescores: z.array(espnLineScoreSchema).optional(),
  // Plural on the scoreboard, singular on the summary header.
  records: z.array(espnRecordSchema).optional(),
  record: z.array(espnRecordSchema).optional(),
});

export const espnCompetitionSchema = z.object({
  id: z.string(),
  date: z.string(),
  status: espnStatusSchema,
  competitors: z.array(espnCompetitorSchema).min(2),
});

export const espnEventSchema = z.object({
  id: z.string(),
  date: z.string(),
  shortName: z.string().optional(),
  competitions: z.array(espnCompetitionSchema).min(1),
});

export const espnScoreboardSchema = z.object({
  events: z.array(espnEventSchema),
});

/** Standings stats are a flat bag; every lookup must tolerate an absent entry. */
export const espnStatSchema = z.object({
  name: z.string(),
  type: z.string().optional(),
  value: z.number().optional(),
  displayValue: z.string().optional(),
});

export const espnStandingsEntrySchema = z.object({
  team: espnTeamSchema,
  stats: z.array(espnStatSchema),
});

export const espnStandingsSchema = z.object({
  children: z
    .array(
      z.object({
        name: z.string(),
        abbreviation: z.string().optional(),
        standings: z.object({
          entries: z.array(espnStandingsEntrySchema),
        }),
      }),
    )
    .min(1),
});

export const espnTeamsSchema = z.object({
  sports: z
    .array(
      z.object({
        leagues: z
          .array(z.object({ teams: z.array(z.object({ team: espnTeamSchema })) }))
          .min(1),
      }),
    )
    .min(1),
});

export type EspnScoreboard = z.infer<typeof espnScoreboardSchema>;
export type EspnEvent = z.infer<typeof espnEventSchema>;
export type EspnCompetitor = z.infer<typeof espnCompetitorSchema>;
export type EspnStandings = z.infer<typeof espnStandingsSchema>;
export type EspnStandingsEntry = z.infer<typeof espnStandingsEntrySchema>;
export type EspnTeams = z.infer<typeof espnTeamsSchema>;
export type EspnTeam = z.infer<typeof espnTeamSchema>;

/* ── summary ──────────────────────────────────────────────────────────────── */

export const espnTeamStatSchema = z.object({
  name: z.string(),
  displayValue: z.string(),
  label: z.string().optional(),
  abbreviation: z.string().optional(),
});

export const espnBoxscoreTeamSchema = z.object({
  team: espnTeamSchema,
  homeAway: z.enum(['home', 'away']).optional(),
  statistics: z.array(espnTeamStatSchema),
});

/**
 * Player stats arrive as parallel arrays: `labels` names the columns and each
 * athlete's `stats` holds the values in that order, all as strings.
 */
export const espnPlayerGroupSchema = z.object({
  team: espnTeamSchema,
  statistics: z.array(
    z.object({
      labels: z.array(z.string()),
      athletes: z.array(
        z.object({
          athlete: z.object({
            id: z.string(),
            displayName: z.string(),
            shortName: z.string().optional(),
            // Nullish like the roster's, which arrives `null` rather than absent.
            jersey: z.string().nullish(),
            position: z.object({ abbreviation: z.string().optional() }).optional(),
          }),
          stats: z.array(z.string()),
          starter: z.boolean().optional(),
          didNotPlay: z.boolean().optional(),
        }),
      ),
    }),
  ),
});

export const espnPlaySchema = z.object({
  id: z.string(),
  text: z.string().optional(),
  scoringPlay: z.boolean().optional(),
  awayScore: z.number(),
  homeScore: z.number(),
  period: z.object({ number: z.number().int() }),
  clock: z.object({ displayValue: z.string() }),
  // Absent on game-level events such as "End of Game".
  team: z.object({ id: z.string() }).optional(),
});

export const espnSummarySchema = z.object({
  header: z.object({
    id: z.string(),
    competitions: z.array(espnCompetitionSchema).min(1),
  }),
  boxscore: z
    .object({
      teams: z.array(espnBoxscoreTeamSchema).optional(),
      players: z.array(espnPlayerGroupSchema).optional(),
    })
    .optional(),
  plays: z.array(espnPlaySchema).optional(),
});

export type EspnSummary = z.infer<typeof espnSummarySchema>;
export type EspnPlayerGroup = z.infer<typeof espnPlayerGroupSchema>;
export type EspnBoxscoreTeam = z.infer<typeof espnBoxscoreTeamSchema>;

/* ── athlete ──────────────────────────────────────────────────────────────── */

export const espnAthleteSchema = z.object({
  athlete: z.object({
    id: z.string(),
    displayName: z.string(),
    jersey: z.string().optional(),
    displayHeight: z.string().optional(),
    age: z.number().int().optional(),
    debutYear: z.number().int().optional(),
    position: z.object({ displayName: z.string().optional() }).optional(),
    team: espnTeamSchema.partial({ abbreviation: true, displayName: true }).optional(),
    statsSummary: z
      .object({
        statistics: z.array(
          z.object({
            name: z.string(),
            displayName: z.string().optional(),
            displayValue: z.string(),
            rank: z.number().int().optional(),
          }),
        ),
      })
      .optional(),
  }),
  season: z.object({ year: z.number().int().optional() }).optional(),
});

/** Game log: `labels` names the columns, each event's `stats` holds strings. */
export const espnGameLogSchema = z.object({
  labels: z.array(z.string()).optional(),
  seasonTypes: z
    .array(
      z.object({
        categories: z.array(
          z.object({
            events: z.array(
              z.object({ eventId: z.string(), stats: z.array(z.string()) }),
            ),
          }),
        ),
      }),
    )
    .optional(),
  events: z
    .record(
      z.string(),
      z.object({
        id: z.string().optional(),
        atVs: z.string().optional(),
        score: z.string().optional(),
        gameResult: z.string().optional(),
        gameDate: z.string().optional(),
        opponent: z.object({ abbreviation: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

export type EspnAthlete = z.infer<typeof espnAthleteSchema>;
export type EspnGameLog = z.infer<typeof espnGameLogSchema>;

/* ── roster ───────────────────────────────────────────────────────────────── */

/**
 * A team roster with `?enable=stats`.
 *
 * This endpoint exists because a pre-game summary carries no roster and no
 * player stats at all — its `boxscore` holds only `teams`. Four season
 * averages arrive per athlete, spread across two categories: `general` holds
 * REB, `offensive` holds PTS, AST and FG%.
 *
 * Shaped from the real payload, not from guesses. `jersey` is sometimes `null`
 * rather than absent, `positionGroups[].position` arrives `null` and is
 * therefore left out entirely, and an athlete with no games played has a
 * `splits` object with no `categories` key — so every level of the statistics
 * tree is optional.
 */
/**
 * The single-team endpoint, `nba/teams/{id}`.
 *
 * `record.items` repeats the flat name/value shape standings use, so every
 * lookup has to tolerate a missing stat. `standingSummary` is deliberately
 * not read anywhere: it is the *division* standing — "2nd in Atlantic
 * Division" — and the header chip shows the conference.
 */
export const espnTeamRecordItemSchema = z.object({
  type: z.string().optional(),
  summary: z.string().optional(),
  stats: z.array(z.object({ name: z.string(), value: z.number() })).optional(),
});

export const espnTeamDetailSchema = z.object({
  team: espnTeamSchema.extend({
    logos: z
      .array(z.object({ href: z.string(), rel: z.array(z.string()).optional() }))
      .optional(),
    standingSummary: z.string().optional(),
    record: z.object({ items: z.array(espnTeamRecordItemSchema).optional() }).optional(),
  }),
});

export type EspnTeamDetail = z.infer<typeof espnTeamDetailSchema>;

/**
 * A team's season schedule, `nba/teams/{id}/schedule`.
 *
 * Three things differ from the scoreboard, all of them load-bearing:
 * `score` is an object here rather than a bare string; `winner` is **absent**
 * on a game that has not been played rather than `false`; and the competitor's
 * team carries no colour, so the teams endpoint remains the only source for
 * one.
 */
export const espnScheduleCompetitorSchema = z.object({
  id: z.string(),
  homeAway: z.enum(['home', 'away']),
  winner: z.boolean().optional(),
  score: z.object({ value: z.number(), displayValue: z.string().optional() }).optional(),
  team: espnTeamSchema,
});

export const espnBroadcastSchema = z.object({
  type: z.object({ shortName: z.string().optional() }).optional(),
  media: z.object({ shortName: z.string().optional() }).optional(),
});

export const espnScheduleEventSchema = z.object({
  id: z.string(),
  date: z.string(),
  competitions: z
    .array(
      z.object({
        competitors: z.array(espnScheduleCompetitorSchema).min(2),
        // An empty array on a game already played, not an absent key.
        broadcasts: z.array(espnBroadcastSchema).optional(),
        status: espnStatusSchema,
      }),
    )
    .min(1),
});

export const espnTeamScheduleSchema = z.object({
  team: z.object({ id: z.string() }),
  events: z.array(espnScheduleEventSchema),
});

export type EspnTeamSchedule = z.infer<typeof espnTeamScheduleSchema>;
export type EspnScheduleEvent = z.infer<typeof espnScheduleEventSchema>;
export type EspnBroadcast = z.infer<typeof espnBroadcastSchema>;

/**
 * The league-wide by-team stats table, `v3/.../statistics/byteam`.
 *
 * The whole league in one response, which is what makes a league rank
 * computable at all. Three things about its shape:
 *
 *   - Stat **names live only at the top level**, in `categories[].names`, and
 *     join to each team's `values` **positionally**.
 *   - Each category appears twice per team, `splitId: "0"` for the team and
 *     `"900"` for its opponents. It is a string, and absent on `differential`.
 *   - `values` are numbers and `totals` are preformatted display strings.
 *
 * `ranks` is parsed but never read: those are division ranks, 1-5, with "-"
 * for most entries. See `src/lib/statRank.ts`.
 */
export const espnByTeamCategorySchema = z.object({
  name: z.string(),
  splitId: z.string().optional(),
  names: z.array(z.string()).optional(),
  values: z.array(z.number()).optional(),
  totals: z.array(z.string()).optional(),
  ranks: z.array(z.string()).optional(),
});

export const espnByTeamStatsSchema = z.object({
  categories: z.array(espnByTeamCategorySchema),
  teams: z.array(
    z.object({
      team: z.object({ id: z.string(), abbreviation: z.string().optional() }),
      categories: z.array(espnByTeamCategorySchema),
    }),
  ),
});

export type EspnByTeamStats = z.infer<typeof espnByTeamStatsSchema>;
export type EspnByTeamEntry = EspnByTeamStats['teams'][number];

/**
 * League-wide injuries, `nba/injuries`.
 *
 * Team-scoped is not an option: `teams/{id}/injuries` returns `{}`. Groups
 * are keyed by team id, and **a team with no injuries is absent from the
 * array entirely** rather than present and empty — which is how the empty
 * state gets exercised, Boston having had none at capture.
 *
 * An injury carries no `athlete.id`, so a row names a player it cannot link
 * to, and `status` is not modelled as an enum: only "Out" has ever been seen
 * while the design shows Questionable and Probable.
 */
export const espnInjuryItemSchema = z.object({
  id: z.string().optional(),
  status: z.string().optional(),
  shortComment: z.string().optional(),
  athlete: z.object({
    displayName: z.string(),
    position: z.object({ abbreviation: z.string().optional() }).nullish(),
  }),
  details: z
    .object({
      type: z.string().optional(),
      detail: z.string().optional(),
      side: z.string().optional(),
      returnDate: z.string().optional(),
    })
    .optional(),
  type: z
    .object({
      description: z.string().optional(),
      abbreviation: z.string().optional(),
    })
    .optional(),
});

export const espnInjuriesSchema = z.object({
  injuries: z.array(
    z.object({
      id: z.string(),
      displayName: z.string().optional(),
      injuries: z.array(espnInjuryItemSchema),
    }),
  ),
});

export type EspnInjuries = z.infer<typeof espnInjuriesSchema>;

/**
 * Team news, `nba/news?team={id}`.
 *
 * `id` arrives as a number here, unlike every other id ESPN sends us, so it
 * is accepted either way and stringified at the boundary. `type` is the
 * useful category — Preview, Recap, Story — where `categories[]` is mostly
 * "NBA" repeated. Images come in kinds: `header` is a photograph, `stitcher`
 * a generated matchup graphic.
 */
export const espnNewsImageSchema = z.object({
  type: z.string().optional(),
  url: z.string(),
});

export const espnNewsArticleSchema = z.object({
  id: z.union([z.string(), z.number()]),
  type: z.string().optional(),
  headline: z.string(),
  published: z.string(),
  images: z.array(espnNewsImageSchema).optional(),
  links: z.object({ web: z.object({ href: z.string() }).optional() }).optional(),
});

export type EspnNewsImage = z.infer<typeof espnNewsImageSchema>;

export const espnNewsSchema = z.object({
  articles: z.array(espnNewsArticleSchema),
});

export type EspnNews = z.infer<typeof espnNewsSchema>;

export const espnRosterStatSchema = z.object({
  name: z.string(),
  displayName: z.string().optional(),
  abbreviation: z.string().optional(),
  value: z.number().optional(),
  displayValue: z.string().optional(),
  rank: z.number().int().optional(),
});

export const espnRosterAthleteSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  jersey: z.string().nullish(),
  // Both have always been present, but `jersey` taught us that an athlete
  // field can arrive null rather than absent, so neither is assumed.
  displayHeight: z.string().nullish(),
  age: z.number().int().positive().nullish(),
  position: z.object({ abbreviation: z.string().optional() }).nullish(),
  statistics: z
    .object({
      splits: z
        .object({
          categories: z
            .array(z.object({ name: z.string(), stats: z.array(espnRosterStatSchema) }))
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

export const espnRosterSchema = z.object({
  season: z.object({ year: z.number().int().optional() }).optional(),
  positionGroups: z.array(z.object({ athletes: z.array(espnRosterAthleteSchema) })),
});

export type EspnRoster = z.infer<typeof espnRosterSchema>;
export type EspnRosterAthlete = z.infer<typeof espnRosterAthleteSchema>;
