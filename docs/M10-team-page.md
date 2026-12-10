# M10 — Team page: working notes

Acceptance criteria live in `docs/PLAN.md`; traceability in `docs/TEST_PLAN.md`. This
file is the working record for the milestone — what was found upstream, what was
decided and why, and the order the work goes in. It exists because most of what shaped
this milestone is not expressible as an acceptance criterion: it is what ESPN does and
does not return.

Design: `docs/design/teams/5 · Team (favorite)@2x.png` — Overview tab, followed state.
The other four tabs are extrapolated from its vocabulary.

## Why

Team names appear in the standings table, the games feed and the game detail header, and
none of them lead anywhere. `FollowingPage` is still a `Placeholder` and "following and
alerts" sits under Later in `PLAN.md` with nothing behind it.

M10 adds `/team/:teamId` with five tabs, plus the favorites mechanism that finally gives
the Following tab something to list.

## What ESPN actually returns

Probed live 2026-12-09. Three findings shaped the design.

1. **ESPN's `ranks` are division ranks, not league ranks.** On `statistics/byteam`,
   Boston reads `fieldGoalsAttempted rank 1` and `gamesPlayed rank 1`; no value anywhere
   exceeds 5. They are 1–5 within the division. Unusable for "#4 NBA".
2. **ESPN publishes no offensive, defensive or net rating, and no pace**, on any
   endpoint.
3. **`statistics/byteam` returns all 30 teams with raw totals plus an opponent split**
   (`splitId: 900` beside the team's `splitId: 0`). Both gaps above therefore close by
   computation rather than by faking, from a single HTTP call.

| Purpose  | Endpoint                                                        | Status                                                    |
| -------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| Team     | `site.api…/nba/teams/{id}`                                      | colour, `record.items[].summary`, `playoffSeed`, `streak` |
| Schedule | `site.api…/nba/teams/{id}/schedule`                             | 83 events, scores, `winner`, `broadcasts`                 |
| Stats    | `site.web.api…/v3/…/statistics/byteam?season=2027&seasontype=2` | all 30 teams, team + opponent splits                      |
| Injuries | `site.api…/nba/injuries`                                        | league-wide, 28 team groups                               |
| News     | `site.api…/nba/news?team={id}`                                  | headline, `published`, image, categories                  |
| Roster   | `site.web.api…/teams/{id}/roster?enable=stats`                  | already proxied in M9                                     |

Dead ends, recorded so nobody tries them again: `…/teams/{id}/injuries` returns `{}`,
and `…/v3/…/teams/{id}/statistics` 404s.

Two limits to accept. The injuries payload carries **no `athlete.id`**, so injury rows
cannot link to player pages. And Boston currently has **zero injuries**, so the empty
state is a live case, not a hypothetical one.

### Derived stats

```
TmPoss  ≈ FGA + 0.44·FTA − ORB + TO      (opponents likewise, off splitId 900)
Poss     = (TmPoss + OppPoss) / 2        one shared estimate, both sides
ORtg     = 100 · PTS / Poss
DRtg     = 100 · OppPTS / Poss
NetRtg   = ORtg − DRtg
Pace     = Poss / GP
```

**Why one shared possession count rather than each side's own** (corrected at step 4,
having first been written the other way). Basketball alternates possessions, so the two
estimates should agree — but they drift about a percent apart over a season. Rating the
offence against the team's own count and the defence against the opponents' reads
Boston's net as **7.42**, when they actually outscored opponents by **8.75 per 100**.
The whole of that gap is the choice of denominator. Sharing one estimate makes `NetRtg`
exactly the point differential per 100 possessions, which is what a reader takes it to
mean, and it is what Basketball-Reference does. A unit test asserts that identity rather
than describing it.

League rank is computed across the 30 teams in the same payload, per stat, with a
direction — `lower` is better for defensive rating and turnovers, `higher` for the rest.
Ranking reads unrounded values, so rounding never manufactures a tie between two teams
that are not level.

`rankBy` throws on a value it cannot rank rather than returning one. The quiet version
is worse than useless: `NaN` is not found in the sorted copy, which reads as rank 0,
which fills the bar completely and presents a broken number as the best in the league.
**The normalizer must therefore drop a team with no ratings from the field entirely**
rather than ranking it with a hole where its value should be — a team that has not
played has no offence yet, not the worst one.

`Pace` treats every game as 48 minutes, so an overtime game slightly understates it.
Kept deliberately: it is consistent with ESPN's own `avgPoints` and every other per-game
figure on the page, and the error is well under a possession.

## Decisions

| Question             | Decision                                                                    |
| -------------------- | --------------------------------------------------------------------------- |
| Other four tabs      | Extrapolate from the Overview mockup, review on the PR                      |
| Follow button        | Gold pill + filled star when following; outline pill + hollow star when not |
| Feed entry point     | `GameRow` stretched-link restructure — one `<a>` per destination            |
| Mock, other 29 teams | Real record/rank/streak from `standings.json`, empty states elsewhere       |
| Season trend         | All games to date; minimum bar width + horizontal scroll past ~20 games     |
| Delivery             | One branch, two stacked PRs                                                 |

### Corrections to the original brief

- **`getTeamRoster(id)` already exists** on `DataProvider` (`src/data/provider.ts:35`,
  from M9). Extend `RosterEntry` with `height`/`age` rather than adding a method. The
  ESPN roster payload already carries `displayHeight` and `age`; they are simply not in
  `espnRosterAthleteSchema` yet. `height: string` empty-when-absent, matching
  `jerseyNumber`; `age?: number` absent-not-zero, matching `plusMinus`.
- **The conference-rank chip cannot come from the team endpoint.** `standingSummary`
  reads `"2nd in Atlantic Division"` — division, not conference. It comes from the
  existing `getStandings()`, which already yields `Conference[]` with `rank`. The same
  call feeds the standings snippet, so the chip and the snippet cannot disagree.
- **Team leaders need no new endpoint** — derived from the roster's `enable=stats`
  season averages.

### Why favorites is not a `DataProvider` method

Same reason `/api/health` is not one: it is user state, not league data. A mock
favorites list would not be a stand-in for anything. `FavoritesStore` is its own
interface with a localStorage implementation, so a backend can replace it later without
touching a component.

## Order of work

### PR 1 — data layer

Unblocked by the remaining tab designs; touches no layout.

| #   | Step                                                                            |
| --- | ------------------------------------------------------------------------------- |
| 1   | M10 acceptance criteria in `PLAN.md`, new risks in `TEST_PLAN.md` §3, this file |
| 2   | Capture ESPN fixtures — team, schedule, byteam stats, injuries, news            |
| 3   | `src/lib/teamForm.ts` — form, streak, margin                                    |
| 4   | `src/lib/teamRatings.ts` — possessions and the four ratings                     |
| 5   | `src/lib/statRank.ts` — rank and fill, with per-stat direction                  |
| 6   | `src/lib/timeAgo.ts`; `onTeamColor()` added to `color.ts`                       |
| 7   | Domain types and Zod schemas; extend `RosterEntry`                              |
| 8   | ESPN schemas and normalizers                                                    |
| 9   | Five proxy routes and their `espnUrls` entries                                  |
| 10  | `EspnProvider` methods                                                          |
| 11  | Celtics mock fixtures; mock provider methods; fallback for the other 29         |
| 12  | Contract snapshots regenerated; live assertions added                           |
| 13  | Verify, open PR 1                                                               |

### PR 2 — the page

| #   | Step                                                                           |
| --- | ------------------------------------------------------------------------------ |
| 14  | Two new tokens — gold for the star, amber for "Questionable"                   |
| 15  | `FavoritesStore`, `localFavoritesStore`, `useFavorites`                        |
| 16  | `Toast` and `ToastProvider`                                                    |
| 17  | Route, `TeamPage` shell, tab bar, `TeamSkeleton`                               |
| 18  | `TeamHeader`, chips, `FollowButton`                                            |
| 19  | Overview tab — form, season trend, leaders, standings snippet, injuries        |
| 20  | Schedule, Roster, Stats, News tabs                                             |
| 21  | Entry points — standings, `GameHeader`, `GameRow` restructure, `FollowingPage` |
| 22  | `e2e/pages/TeamPage.ts`, specs, five tabs added to the a11y scan               |
| 23  | Visual snapshots; feed baselines regenerated after the `GameRow` change        |
| 24  | `TEST_PLAN.md` rows, `NOTES.md` counts                                         |
| 25  | Verify, screenshots, open PR 2                                                 |

## Process

- Tests precede implementation at each step. A step is not done until
  `npm run typecheck && npm run lint && npm run test:unit` passes locally; no success
  claim without the output.
- One commit per step, so a bisect lands somewhere useful.
- Look at each tab in a browser before calling it done. M9.3's clipped `RTG` column
  passed every test and was still broken.
- If ESPN's shape differs from the 2026-12-09 probe, stop and report rather than
  widening a schema until a fixture parses.
- Neither PR gets merged.

## Risks this milestone adds

- **`GameRow` restructure.** The row is currently a single `<Link>`. Team links inside it
  would nest interactive elements — invalid HTML and a certain axe failure. The row
  becomes a container, the game link covers it via an `::after` overlay, and the team
  lines become siblings raised above it. The feed's existing tests and visual baselines
  are the check.
- **Team colour behind header text.** Six teams read better with dark text, and
  `onTeamColor()` picks by contrast, asserted across all 30 colours read from the
  fixture rather than a hand-picked list. Measured at step 6: every colour clears
  **3:1** with the better tone, but **Atlanta and Portland red `#E03A3E` and Brooklyn
  grey `#7A7A7A` cannot clear 4.5:1 against white or near-black** — they top out around
  4.4 whichever way they go. No text colour fixes that; only changing the background
  would, and the background is the team's. So the header's rule is that **nothing
  smaller than large text sits directly on the team colour**. The design already obeys
  it — the record, rank and streak chips each sit on their own darker pill — and a test
  pins both the 3:1 floor and the identity of the three teams that force the rule.
- **Season trend at 82 games.** Four pixels a bar on a 390px viewport. Minimum bar width
  plus horizontal scroll.

## Out of scope

Injury rows do not link to player pages — the payload has no `athlete.id`. Alerts,
following players as opposed to teams, and other leagues stay under Later.
