# Captured ESPN responses

Verbatim responses from ESPN's unofficial endpoints, trimmed only by removing
events (never by editing an event's shape). They exist so a schema change
upstream can be diffed against a known-good payload.

| File                                   | Endpoint                              | Captured   | Contains                                                              |
| -------------------------------------- | ------------------------------------- | ---------- | --------------------------------------------------------------------- |
| `scoreboard-final-2026-11-02.json`     | `nba/scoreboard?dates=20261102`       | 2026-11-03 | Two finished games — one regulation, one overtime (period 5)          |
| `scoreboard-scheduled-2026-11-04.json` | `nba/scoreboard?dates=20261104`       | 2026-11-03 | Two games that have not tipped off                                    |
| `standings-2026-11-03.json`            | `v2/.../nba/standings`                | 2026-11-03 | Both conferences, 15 entries each, full stat arrays                   |
| `teams-2026-11-03.json`                | `nba/teams`                           | 2026-11-03 | All 30 teams with colors and logos                                    |
| `roster-21-2026-11-05.json`            | `v3/.../teams/21/roster?enable=stats` | 2026-11-05 | Phoenix: 17 athletes, 15 with season averages and 2 without           |
| `summary-final-401909907.json`         | `nba/summary?event=401909907`         | 2026-11-03 | A finished game: linescores, team stats, player box score             |
| `summary-pregame-401909289.json`       | `nba/summary?event=401909289`         | 2026-11-06 | PHI @ CLE before tip-off: `boxscore.teams` season averages            |
| `team-2-2026-12-10.json`               | `nba/teams/2`                         | 2026-12-10 | Boston: colour, record summary, `playoffSeed`, `streak`               |
| `team-schedule-2-2026-12-10.json`      | `nba/teams/2/schedule`                | 2026-12-10 | Boston: 6 most recent results (W4 run behind 2 losses) and 2 upcoming |
| `team-stats-byteam-2026-12-10.json`    | `v3/.../statistics/byteam`            | 2026-12-10 | All 30 teams, team and opponent splits — untrimmed, see below         |
| `injuries-2026-12-10.json`             | `nba/injuries`                        | 2026-12-10 | Two team groups, one with 5 injuries and one with 1                   |
| `team-news-2-2026-12-10.json`          | `nba/news?team=2`                     | 2026-12-10 | 6 articles with images, categories and publish times                  |

The two summaries keep only the top-level keys `espnSummarySchema` models —
`header`, `boxscore`, and `plays`. Whole keys are dropped (`odds`, `predictor`,
`pickcenter`, …); nothing inside a kept key is edited.

The schedule keeps 8 of 83 events and the injuries file 2 of 28 team groups.
Whole items were removed; none was edited.

**`team-stats-byteam` is deliberately not trimmed.** It is the one fixture where
the whole league is the point: a league rank is computed by ranking all 30 teams
against each other, so dropping teams would destroy the thing the fixture
exists to prove. At 450 KB it is the largest fixture in the repo, and that is
the price of the feature.

## Missing: a live game

**No live fixture has been captured yet.** Every NBA game had finished when
these were taken, and no other ESPN sport had a game in progress either, so
there was no in-progress response to record. Rather than hand-write one and
label it "captured", the gap is left open.

What this means in practice: the live branch of the normalizer is written
against fields verified to exist in every captured response — `status.period`,
`status.displayClock`, and `status.type.state` — but the exact strings ESPN
sends for an in-progress game (`status.type.name`, `description`, `detail`)
have not been observed. The schema deliberately does not constrain them.

**To close this:** run `npm run capture:espn -- <YYYYMMDD>` while a game is in
progress and commit the result as `scoreboard-live-<date>.json`.

## Notes on the shapes

Things that are not obvious and that the normalizer has to handle:

- `competitor.score` is a **string**, not a number.
- `competitor.linescores` is **absent** on a scheduled game, not an empty array.
- `competitors` is ordered **home first**, so the away team cannot be assumed
  to be index 0.
- `team.color` is hex **without** a leading `#`.
- Standings entries carry **no team color** — the teams endpoint is the only
  source, so standings normalization joins against it by team id.
- Standings entries are **not pre-sorted**; the first entry in the captured
  file is a 1-6 team with `playoffSeed` 13.
- Standings stats are a **flat array keyed by `name`/`type`**, not fixed fields,
  so every lookup has to tolerate a missing stat.
- A **pre-game summary carries no roster and no player stats**. Its `boxscore`
  holds only `teams` — there is no `rosters` key and `boxscore.players` is
  empty. That is why rosters come from a separate endpoint, on the web host.
- `boxscore.teams[].statistics` **means different things before and after tip-off**.
  After, it is that game's stats (`totalRebounds`, `assists`, `pointsInPaint`, …).
  Before, it is the team's **season averages** (`avgPoints`, `avgPointsAgainst`,
  `avgRebounds`, …) plus `streak` and `Last Ten Games`. The two sets overlap
  only on `fieldGoalPct` and `threePointFieldGoalPct`, so reading a pre-game
  summary with the played-game names yields exactly two rows and no error.
  Which set to expect is decided by the game's state, never by sniffing names.
- One pre-game stat name, **`Last Ten Games`, has spaces in it** — it is not
  camelCase like every other name in the array.
- A roster athlete's four season averages are **split across categories**: REB
  under `general`, PTS/AST/FG% under `offensive`. Read them by name, never by
  position.
- A roster athlete with no games played has `statistics.splits` as an **empty
  object** — no `categories` key at all, not an empty array.
- `athlete.jersey` is sometimes **`null`** rather than absent, and
  `positionGroups[].position` arrives `null` on every NBA roster.

### The team-page endpoints (M10)

- Two endpoints that look right are **dead ends**: `teams/{id}/injuries` returns
  `{}`, and `v3/.../teams/{id}/statistics` 404s. Injuries come league-wide and
  are filtered at the proxy; team stats come from the by-team table.
- `team.standingSummary` is the **division** standing — `"2nd in Atlantic
Division"` — not the conference one the header chip shows. Conference rank
  comes from `getStandings()`.
- `team.record.items[]` is the **same flat name/value array** as standings, so
  every lookup has to tolerate a missing stat. `summary` gives `"16-8"` ready
  formatted; `streak` is a bare number. **A losing streak has not been
  observed** — Boston was on W4 at capture — so whether it arrives negative is
  unverified, and the schema does not assume it.
- A schedule competitor's `team` carries **no colour**, like standings. The
  teams endpoint is the only source.
- A **scheduled** schedule event's competitors have no `score` and **no
  `winner` key at all** — not `false`. Absence is how you tell it has not been
  played, not a zero score.
- `broadcasts` may contain **no TV entry**: the captured upcoming game has only
  `Streaming` and `Radio`. Pick by `type.shortName`, never by index.
- `event.shortName` reads `"BOS @ DET"` away but **`"SA VS BOS"` at home** —
  upper-case `VS`, not `vs`.
- In the by-team stats, **`ranks` are division ranks, 1–5** — not league ranks.
  Boston reads `gamesPlayed rank 1`. League rank is ours to compute.
- By-team stat names live in the **top-level `categories[].names`** and are
  joined to each team's `values` / `totals` / `ranks` **positionally**. The
  `general` list contains **`avgRebounds` twice**, at indices 1 and 2, so a
  name→index map built by `indexOf` silently drops one. Build the map from the
  index, not the name.
- Each category appears **twice per team**, `splitId: "0"` for the team and
  `"900"` for its opponents — a **string**, and **absent entirely** on
  `differential`. The opponent split is what makes a defensive rating
  computable.
- `values` are numbers and `totals` are preformatted display strings. Read
  `values`.
- An injury carries **no `athlete.id`**, so an injury row cannot link to a
  player page.
- A team with **no injuries is absent from the array entirely** rather than
  present with an empty list — Boston is not in this capture, which is the
  evidence for the empty state.
- Only **`Out`** appears in the captured injuries. `Questionable` and
  `Probable` are in the design but unobserved here, so the status is not
  modelled as a closed set.
- A news article's `categories[]` mixes `league`, `team`, `event`, `topic`,
  `athlete` and `contributor`. Filter by `type`; index 0 is not a category a
  reader wants.
