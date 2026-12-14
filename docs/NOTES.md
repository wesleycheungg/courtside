# Engineering Notes

Running log of test counts, CI timings, and bugs the tests caught. One entry per
milestone. Numbers here are the source for resume metrics, so they are measured, not
estimated.

## Template

```
## M<n> — <name> (YYYY-MM-DD)

Tests:    unit <n> · component <n> · e2e <n> (× <n> projects) · total <n>
Coverage: <n>% statements on src/data
CI:       quality <m:ss> · e2e <m:ss> · total wall clock <m:ss>

Bugs caught by tests:
- <what broke, which test caught it, at which level>

Flaky:
- <test name, date first seen, disposition>

Notes:
- <decisions, surprises, things to revisit>
```

---

## M1 — Foundation (2026-11-02)

```
Tests:    unit 56 · component 5 · e2e 6 (x 2 projects = 12) · total 73
Coverage: 97% statements on src/data/mock, 86% overall
          (overall is dragged down by placeholder screens with no logic yet)
Local:    unit 1.8s · e2e 9.4s
CI:       quality 16s · e2e 38s · both jobs green on PR #1
```

Bugs caught by tests:

- **Play-by-play ordering assertion was inverted.** The period clock counts
  down, so a newest-first list has _ascending_ seconds remaining. The test as
  first written would have passed on a wrongly-ordered feed. Caught at unit
  level before any UI consumed it.
- **Redundant accessible text on the active nav tab.** A visually-hidden
  "(current section)" span duplicated what `aria-current` already conveys, and
  the accessible-name assertion failing is what surfaced it. The span came out.
- **A stray `.vitest/json/output.json` was committed.** Left over from a one-off
  JSON-reporter run and swept up by a `git add -A`. The `format:check` step
  failed the first CI run on it — the pipeline catching something that passed
  locally, which is the point of having the step.

Notes:

- TypeScript is pinned to 5.9 and eslint to 9: typescript-eslint 8 does not yet
  peer-support TypeScript 7 or eslint 10. Worth revisiting once it does.
- `npm audit` reports 12 moderate advisories, all tracing to one transitive
  `minimatch` DoS inside eslint's own tree. Dev-only, lint-time, and npm's
  suggested fix is a downgrade of typescript-eslint, so they stay for now. Zero
  high or critical.
- The simulated live game needed an absolute `?simTime=` as well as the planned
  relative `?simOffset=`. The game cycles hourly, so an offset alone cannot pin
  a state from an unknown phase — e2e would have been non-deterministic.
- The Playwright mobile project runs iPhone 13 metrics on Chromium rather than
  WebKit. It exists to catch layout breakage at 390x844, and one engine keeps CI
  lean. Add a real WebKit project when cross-browser becomes a goal.

---

## Decision: test-first paused after M1 (2026-11-02)

New features ship without tests until M4, to get the app standing up first. The
73 existing tests stay and must keep passing; CI still runs on every PR but
gates nothing, because branch protection is deliberately left off.

Why this is a real cost, recorded now so M4 is scoped honestly:

- The "bugs caught by tests" log above is the most useful artifact this project
  produces, and it only grows while tests are being written alongside code.
- Retrofitting component and e2e coverage onto finished UI is slower than
  writing it as you go, and tends to produce tests shaped around the
  implementation rather than the requirement.
- The traceability table in `docs/TEST_PLAN.md` will carry unfilled rows for
  every shipped M2/M3/M5 requirement until the catch-up lands.

What protects us in the meantime: the data layer and the sim clock — the parts
M2 and M3 build directly on top of — are the best-covered code in the repo at
97% statements, so regressions there still fail fast. Typecheck and lint still
run on every PR.

M4 scope grows accordingly: it now backfills coverage for everything shipped in
M2, M3, and M5 before adding axe, visual regression, and tagged suites.

---

## M2 part 1 — Games feed on mock data (2026-11-02)

```
Tests:    64 unit/component (+3 vs M1) · 12 e2e · total 76
          No new feature tests — test-first is paused until M4.
Local:    unit 1.9s · e2e 12.5s
```

Shipped: date strip, All/Live filter chips, league-grouped feed with live /
final / scheduled ordering, loading, empty and error states, and 15s polling
that stops once nothing is live. All against the MockProvider.

Bugs caught while building:

- **Scheduled games sorted wrongly, and showed the wrong local day.** Fixtures
  combined the slate date with a UTC time of day, so a game tipping at 02:30
  UTC — a normal 9:30pm ET game — landed on the previous local evening and
  sorted ahead of earlier games. Spotted by eye in a screenshot, not by a test.
  Fixed with an explicit `tipoffDayOffset` on the wire format; the three unit
  tests added alongside the fix are the only new tests in this milestone.
- **Winner/loser emphasis was inverted.** First pass dimmed every team that was
  not winning, which greys out both sides of a live game. Only the losing side
  of a _finished_ game should dim.

Deliberately not built, to avoid non-functional chrome: the search and calendar
icon buttons in the header, and the "On TV" / "Following" filter chips. All four
appear in the design but have nothing behind them yet.

Note: the MockProvider returns the same slate for every date, so the date strip
changes the URL and refetches but shows the same games. Real per-date data
arrives with the ESPN provider.

---

## M2 part 2 — Proxy and EspnProvider (2026-11-02)

```
Tests:    101 unit/component (+37) · 12 e2e · total 113
          26 of the new ones run the normalizer over real captured responses;
          11 cover the proxy's cache, validation and failure paths.
Local:    unit 2.4s · e2e 15.7s
```

Shipped: four edge routes under `api/` (scoreboard, summary, standings, teams)
that fetch, validate with Zod, and cache; `EspnProvider` behind the existing
`DataProvider` interface; real captured fixtures; and a Vite dev middleware so
`npm run dev` serves the routes locally without `vercel dev`.

### What checking the real API changed

Every one of these would have been wrong if the shapes had been assumed:

- `competitor.score` is a **string** (`"117"`), not a number.
- `competitor.linescores` is **absent** on a scheduled game, not `[]`.
- `competitors` is ordered **home first** — indexing `[0]` as away is wrong.
- `team.color` has **no** leading `#`.
- Standings entries carry **no team color at all**, so standings has to join
  against the teams endpoint. This is why there is a fourth proxy route.
- Standings entries arrive **unsorted** — the captured file leads with a 1-6
  team at seed 13.
- Standings stats are a **flat array keyed by name**, not fixed fields, so
  every read has to tolerate an absent stat.

### Open gap: no live fixture

No NBA game — and no game in any other ESPN sport — was in progress when the
fixtures were captured, so there is no recorded in-progress response. The live
branch is written only against fields verified present in every capture
(`status.period`, `status.displayClock`, `status.type.state`) and the schema
deliberately does not constrain the unobserved strings. `npm run capture:espn`
closes this during any game. Tracked as a partial criterion in `docs/PLAN.md`.

### Verified by hand

Ran the real route handlers against live ESPN: all four returned 200 and
validated, the second scoreboard call served `x-courtside-cache: hit`, and a
malformed date returned 400. Loaded the feed with `VITE_DATA_PROVIDER=espn` and
confirmed 15 real finals render with correct winners, overtime labelling and
records — with **zero** requests to any espn.com host from the browser.

Bug found: the "Sample data for demo purposes" footer showed even on live data.
Now switches to the ESPN attribution when the provider is live.

---

## M3 — Game detail (2026-11-03)

```
Tests:    101 unit/component · 12 e2e · total 113 (no new ones)
Local:    unit 2.4s · e2e 16.9s
```

Shipped: `/game/:id` with Summary, Box score, Plays and Shots tabs; the active
tab lives in the URL and survives a refresh. Score by quarter, team stat
comparison, box score with a team toggle, and newest-first play-by-play. Feed
rows are now links. Works against both providers — the ESPN summary endpoint is
normalized end to end.

### Two shapes for the same field

The summary endpoint does **not** send what the scoreboard sends, even for
identical concepts. Caught by the Zod schema on first run rather than by an
undefined reaching the UI:

| Field      | Scoreboard                       | Summary header                                  |
| ---------- | -------------------------------- | ----------------------------------------------- |
| line score | `{ value: 30, period: 1 }`       | `{ displayValue: "30" }` — no number, no period |
| records    | `records: [...]`                 | `record: [...]` — singular                      |
| status     | `{ period, displayClock, type }` | `{ type }` only                                 |

Resolved with a `lineScoreValue` helper, accepting both record keys, and making
`period`/`displayClock` optional with the period derived from line-score count.
This is the clearest argument so far for validating at the boundary: three
silent `undefined`s became three readable parse errors with field paths.

The box score is label-indexed — `labels` names the columns and each athlete's
`stats` holds strings in that order — so nothing reads a fixed column position.

### Bugs found by eye

- **Team names clipped at 390px.** A three-digit score squeezed the team
  columns. Score now uses `clamp()` and names wrap. Verified
  `scrollWidth - clientWidth === 0` on the detail page.
- **Full player names pushed the stat columns off screen.** The design uses
  "J. Tatum"; now abbreviated at render.
- **Minutes rendered as `30.2`.** Rounded for display.

Both of the first two are component-level issues that a rendering test would
have caught immediately — the second milestone running where visual bugs were
found by looking rather than by a test. M4's backfill is the fix.

### Scope note

The Shots tab ships as an explicit empty state, which is its M3 criterion. Shot
charts need per-shot coordinates and stay in the Later bucket — the summary
response does carry a `shotChartAvailable` flag and `coordinate` on plays, so
the data exists when we want it.

---

## M5 — Standings and Player (2026-11-03)

```
Tests:    101 unit/component · 12 e2e · total 113 (no new ones)
Local:    unit 2.4s · e2e 10.6s
```

Standings with East/West tabs, seed markers and a legend; player page with
season-average tiles, a recent-points chart, game log and shooting splits.
Box-score rows link through to the player. Both screens work on mock and live.

Two new ESPN endpoints, both on `site.web.api.espn.com` rather than the
`site.api.espn.com` host everything else uses — worth knowing, it is a separate
base URL in `api/_lib/espn.ts`:

- `/athletes/{id}` — profile plus `statsSummary` carrying season averages and
  their league ranks.
- `/athletes/{id}/gamelog` — label-indexed like the box score.

Shooting splits are summed from the game log, because the athlete endpoint
gives percentages but not makes and attempts, and the design shows both. The
summed FG% came out at 45.1%, matching ESPN's own `fieldGoalPct` for the same
player — a useful independent check that the summing is right.

### Deviation from the design

The design's "Shooting by zone" panel (restricted area, paint, mid-range,
above the break) needs per-shot coordinates, which neither endpoint carries.
Shipped FG / 3PT / FT splits instead — real data, same panel shape. Zones go
with the shot charts in the Later bucket; `shotChartAvailable` and per-play
`coordinate` in the summary response are the way in when we want them.

### Domain change

`Player.seasonAverages` went from four fixed numeric fields to a `StatTile[]`,
and `heightInches: number` to `height: string`. Providers expose different
stats and format height differently, and the page only ever renders what it is
handed. `shootingSplits` is new.

### Bug found by eye

Standings clipped the STRK column at 390px — cell padding and the team-name
font were too generous. Tightened; the table now fits with zero inner scroll.
Third milestone running where a layout bug was caught by looking rather than by
a test.

---

## M4 — Quality pass (2026-11-03)

```
Tests:    250 unit/component (+149) · 84 e2e (+72) · 18 visual · total 352
Coverage: 86% statements, 73% branches overall
Local:    unit 3.2s · e2e 54.7s · smoke ~10s
```

The catch-up for the paused milestones, plus the quality tooling.

### Bugs the backfill found

Five, four of which were user-visible:

1. **`?date=2026-13-45` silently loaded a different day.** `new Date(2026, 12, 45)`
   rolls over to 2027-02-14 rather than failing, so the shape check passed and
   the feed quietly showed the wrong date. Now validated by round-trip.
2. **Team badges failed contrast on seven team colours.** White on Blazers red
   is 4.33:1, and near-black on it is 4.36:1 — at 10px bold, mid-tone colours
   fail _both_ ways, so choosing a text colour cannot fix it. The badge now
   darkens the team colour just enough for white to clear 4.5:1.
3. **Game rows and date buttons broke WCAG 2.5.3.** Both used `aria-label` to
   replace their visible text; the rule requires the accessible name to
   _contain_ it. Hidden text inside the control now appends instead.
4. **`aria-label` on a `<p>`** — prohibited without a role. The scoreline used
   one. Replaced with visually-hidden text.
5. **Player header subtext at 85% white** failed AA on mid-tone team colours.

Items 2 to 5 were all found by axe, none by eye across three milestones of
looking at these screens. That is the argument for the tool.

### Deliberate design choices

- **Provider injection over module mocking.** Component tests pass a stub
  through a `DataProviderScope` context rather than `vi.mock`-ing the data
  layer, so they exercise the same code path production runs. The test plan
  already claimed this; now it is true.
- **Builders over fixtures.** `src/test/builders.ts` gives every domain object
  a sane default so a test states only what it cares about. `build()` treats an
  explicit `undefined` as "remove this field", which is how a test models a
  team with no record under `exactOptionalPropertyTypes`.
- **Smoke gate before the full suite.** ~10s of core journeys run first in CI,
  so an obvious break fails before the full minute is spent confirming it. It
  does re-run those tests, which is a deliberate trade.
- **Flaky reporting.** `scripts/flaky-report.mjs` reads Playwright's JSON and
  separates retried-then-passed from genuine passes, writing both to the CI
  step summary. Playwright's own count blends them.

### Visual snapshots: macOS only for now

Baselines are platform-specific — macOS and Linux font rasterisation differ far
beyond any sane tolerance. No Docker on this machine, so Linux baselines could
not be generated locally. The committed baselines are macOS and enforced by
`npm run test:visual`; the CI e2e run excludes them via `--grep-invert @visual`.

The `visual-baselines` workflow generates Linux PNGs on demand — run it,
download the artifact, commit it, and drop the grep-invert.

### Flaky

None observed. One near-miss worth recording: running `vite preview` by hand on
port 4173 while Playwright's `webServer` had `reuseExistingServer` on made axe
scan a stale build and report seven phantom failures. Not test flake, but the
same class of confusion — kill stray preview servers before trusting a run.

---

## M6 — Contract tests and cache (2026-11-03)

```
Tests:    317 unit/component (+67) · 18 live contract (scheduled) · 84 e2e · 18 visual
Coverage: 86% statements, 73% branches overall
Local:    unit 8.2s (was 3.2s) · contract 1.5s · e2e 54.7s · smoke ~10s
```

Two halves that only look related: a contract suite that watches ESPN for shape
changes, and a Postgres cache that exists so the data can be asserted about in
SQL.

### The unit suite got 2.5× slower, on purpose

3.2s to 8.2s. PGlite boots a real Postgres per test file, and the SQL assertions
are worth that: they run the same `.sql` files that would run in psql against
production, so the checks a reviewer reads are the checks that execute. The
alternative — asserting the arithmetic in TypeScript against a mock client —
would have tested a reimplementation of the query rather than the query.

### The invariant changed how the cache writes

Writing "score equals the sum of its quarters" as SQL rather than prose forced
two cases that an upsert-per-row cache would have got wrong:

1. **Stale period rows.** Upserting quarters leaves a row behind when a game is
   corrected _downward_ — an overtime reversed, a mis-parsed fifth period. The
   sum then exceeds the total and the invariant breaks, from a write that looked
   successful. `saveGames` now deletes period rows outside the set it just
   wrote, matched on period number rather than count, because the stale row is
   not always the highest-numbered one.
2. **Seed collisions in standings.** Seeds are unique per conference, so two
   teams passing each other collide mid-update against the rows still holding
   the old seeds. Standings are replaced per conference instead of upserted.

Neither was a user-visible bug — the cache is new and nothing reads it yet. Both
are the kind of thing that would have become one, silently, once M7's health
page started reporting from these tables.

### Vite rewrites `new URL(..., import.meta.url)`

The snapshot writer resolved its output directory that way, and Vite rewrote the
expression into a bundled asset reference, which for a file it cannot see at
build time resolves to `undefined`. The symptom was a file named, literally,
`contract/undefined` holding the teams snapshot — and the snapshot test passing
anyway, because the write and the read agreed with each other. Both the snapshot
loader and the validation loader now use `path.join(dirname(fileURLToPath(...)))`,
with a comment in each saying why. The stray file is deleted.

### What ESPN is actually doing

First live run, 2026-11-03: all 18 checks pass, no field we read changed type,
nothing we read stopped being sent. The quirks the normalizer is built on all
still hold — `score` is a string, `competitors` is home-first, colours have no
leading `#`. Those are asserted individually because each one is a silently
wrong score rather than a parse error if it changes.

Drift _was_ reported, as notes rather than failures: ESPN sends a few dozen
fields beside ones we read on `athlete` and `gamelog` — `season.startDate`,
`events{}.homeTeamScore`, team logos. The diff deliberately reports only direct
children of paths the schema already models; listing every unmodelled key would
bury the signal under several hundred lines. A rename still surfaces, as a
`missing` and an `added` under the same parent, which is the case worth catching.

### Deliberate design choices

- **The snapshot is a flat `path -> type` map, not nested JSON.** One line per
  field, so an added optional key is a one-line diff in a PR instead of a
  reindented block. Both halves of the comparison — Zod schema and live payload
  — emit the same type vocabulary, so they are directly comparable.
- **The fingerprint is derived, not asserted.** It is a hash of the fields block,
  checked against a recomputation, so a snapshot cannot be hand-edited into
  agreeing with itself.
- **The cache maps through the app's own normalizers.** `db/rows.ts` builds rows
  from `normalizeEspnScoreboard` and a newly extracted `normalizeEspnPeriods`
  rather than reading the wire format again. If it mapped ESPN independently the
  SQL would be checking the cache's arithmetic, not the app's — and the only
  invariant worth proving is about the number a user sees.
- **The cache can never fail a request.** `cacheQuietly` swallows and logs, the
  route does not await it, and `getSqlClient()` returns `null` with no
  `DATABASE_URL` rather than throwing. A deploy with no database serves scores
  exactly as it did before M6, which is also what keeps CI and a fresh clone
  working with no service to stand up.
- **Contract runs on its own workflow, daily at 13:00 UTC.** After even a
  west-coast game has finished, so the slate it discovers is complete, and never
  `cancel-in-progress` — each run is a datapoint about that day's payloads. It
  walks back up to 10 days for a slate with games, so the offseason and dark
  days do not read as contract failures.

### Not done

No Postgres instance is provisioned. The write-through path is covered against
real Postgres in CI, but nothing has written a row to a hosted database yet —
set `DATABASE_URL` in Vercel, run `npm run db:migrate`, and the proxy starts
caching. Tracked in `docs/PLAN.md` under M6.

### Flaky

None observed. The live contract suite is the one place flake is expected
eventually, which is exactly why it is off the PR path and set to `retry: 0` — a
flake there is information about ESPN, not something to paper over.

---

## M7 — Observability and polish (2026-11-03)

```
Tests:    358 vitest (+41: 267 src · 91 api/db/contract) · 98 e2e (+14) · 18 visual
Coverage: 87.5% statements, 75.5% branches (was 86 / 73)
Local:    unit 9.5s · e2e 29.6s · smoke 12.9s · visual 14.6s · lighthouse ~2m
Lighthouse (mobile, median of 3): feed 96 · game detail 98 · standings 100
          accessibility, best practices and SEO 100 on all three
Bundle:   504 kB raw / 150 kB gzip JS · 31 kB CSS
```

A health endpoint, skeleton loaders, a Lighthouse budget in CI, and a README
that finally shows the thing.

### A health page instead of Sentry

The criterion allowed either. The health route won because it answers the
questions from inside the deployment, with nothing to sign up for in the
setup instructions — a fork runs `npm install` and gets the same diagnostics.
It reports three things, each measured where it can actually be measured:

- **Upstream** — a real probe through the same `fetchEspn` the routes use,
  under the same cache key. A check during a busy minute is served from the
  twelve-second memory cache rather than adding load, and a cold check warms
  the cache the next scoreboard request reads. Verified by hand against live
  ESPN: first call 221 ms and `servedFromCache: false`, second call 0 ms and
  `true`.
- **Schema** — the proxy's own validation log, which now records the last Zod
  result per instance. That is deliberately the live result, not the contract
  suite's: the contract run says what ESPN sent at 13:00 UTC, the log says
  what this instance parsed a moment ago.
- **Cache age** — `max(fetched_at)` per table, which M6's `cacheAge` already
  existed to answer.

Three decisions worth recording:

1. **It is not on `DataProvider`.** Routing it through the provider seam would
   mean MockProvider inventing a health report, and the page would stop being a
   diagnostic. It fetches `/api/health` directly and parses it with a Zod
   schema that `api/health.ts` also imports, so the two sides cannot drift.
2. **A `down` report is served with 503, body intact.** An uptime monitor sees
   a failure without reading the body; the page still renders the report,
   because "ESPN is unreachable" is more use than a generic error.
3. **No database is not unhealthy.** `configured: false` reports as OK. A
   configured database that cannot be reached is `degraded`. That asymmetry is
   the whole point of M6's optional cache.

The screen is not in the bottom nav — it is an operator's screen, not a tab a
fan needs.

### Measuring beat assuming, twice

**Code splitting made it worse.** Lazy-loading every route except the feed cut
the entry bundle from 504 kB to 357 kB, which looked like a win until the
numbers came in: standings went from performance 100 and LCP 0.8 s to 97 and
2.6 s, because a tap now waits for a chunk fetch before anything can render.
The app is small enough that one bundle beats a waterfall. Reverted, and the
measurement is why.

**The first "failure" was the machine.** The first local Lighthouse run scored
75 on standings with TBT at 1,410 ms. Nothing was wrong with the page — five
stray dev and preview servers were still running from earlier in the session.
Killing them took the same page to 100 with TBT at 10 ms. This is the second
time this project has been fooled by a stray server (see M4's near-miss), so
the gate now takes the **median of three runs** per screen, which is
Lighthouse's own advice and what stops a busy CI runner from failing a PR.

### Bugs Lighthouse found

- **No favicon.** Every page load requested `/favicon.ico`, 404'd, and logged a
  console error — a best-practices deduction on every screen, and a real 404 in
  production. Added an SVG favicon and the `<link>` that stops the `.ico`
  request.
- **No robots.txt**, which capped SEO at 91.

Both now score 100. Neither is dramatic; both are the kind of thing nobody
notices by looking, which is the argument for having a budget at all.

### Skeletons are built from the real classes

Each screen's skeleton reuses the layout classes of the thing it stands in for
— `league-section`, `game-row`, `panel` — rather than approximating them, so
the placeholder occupies the box the content will by construction instead of by
a developer keeping two files in sync. Measured CLS is 0.001 on the feed and 0
elsewhere.

The accessible shape matters more than the visual one: every skeleton block is
`aria-hidden`, and the region carries one visually-hidden status with
`aria-busy`. A screen reader hears "Loading games" once, exactly as it did when
the loading state was a sentence — which is also why the existing component
assertions still pass unchanged.

One thing the skeletons cannot show in e2e: with the mock provider, data
arrives in the same tick, so no test can catch the feed skeleton on screen. The
health page can, because it really does fetch — its e2e holds the response open
behind a gate the test releases, so the loading assertion needs no timer.

### Not done

- Branch protection still has to be set in GitHub, and the Lighthouse job is
  deliberately not in the required checks: it runs and reports on every PR, but
  a score is a measurement of a shared runner as much as of the page.
- `/game/mock-final-gsw-okc` has LCP 2.3 s under mobile throttling against
  0.8 s elsewhere, with a performance score of 98. Unthrottled the same element
  paints at 152 ms, so this is font-and-throttling, not a layout problem. Worth
  a look if the budget is ever raised.
- `npm audit` now reports 16 moderate advisories, up from 12: Lighthouse pulls
  in the same transitive `minimatch` the eslint tree already had. Dev-only,
  zero high or critical.

### Flaky

None observed across the e2e, visual and smoke suites. The Lighthouse gate is
the new candidate — median-of-three is the mitigation, and the first CI run
will say whether it is enough.

---

## M8 — Date picker (2026-11-03)

```
Tests:    399 vitest (+41: 308 src · 91 api/db/contract) · 108 e2e (+10) · 18 visual
Coverage: 88.8% statements, 76.9% branches (was 87.5 / 75.5)
Local:    unit 10.1s · e2e 28.6s · smoke 11.6s · visual 16.8s
Lighthouse (mobile, median of 3): feed 100 · game detail 98 · standings 100
          accessibility, best practices and SEO 100 on all three
Bundle:   508 kB raw / 152 kB gzip JS · 33 kB CSS
```

The five-day strip became a FotMob-style bar: prev/next arrows either side of
the current date, which opens a month calendar.

### What the strip was actually costing

The strip spent the full width on five days and still could not reach a sixth.
Any date further out than two days needed the URL typed by hand. The bar gives
back the width, and the calendar reaches any date at all — so the control got
smaller and more capable at the same time.

### Month arithmetic is where this would have broken

`setMonth` is not month arithmetic. January 31 plus one month is March 3,
because February has no 31st and `Date` rolls the overflow forward. A calendar
paging on that would skip February entirely from any 31-day month — a bug that
only appears in four months of the year and only from the end of them.

`addMonths` moves to the 1st first, then clamps the day to what the target
month has. `addMonths: clamps rather than skipping a short month` pins all
three cases, including the leap-year one, and there is a component test that
pages from January 31 and asserts February is what appears.

### One tab stop, not forty-two

A month grid is up to 42 buttons. Left alone, every one is a tab stop, and a
keyboard user who opened the calendar would need 42 presses to get back to the
page. The grid uses roving tabindex instead: exactly one day is tabbable, the
arrows move it, and an effect moves real DOM focus to follow.

That is asserted directly (`keeps one tab stop in the grid, not one per day`)
rather than left to the a11y scan, because axe has no opinion about it — it is
a usability property, not a violation.

Focus moving and selection changing are deliberately separate. Arrowing across
the grid pages the month on show but fires no query; only Enter or a click
loads a day. `does not load a new day just for arrowing around` is the guard —
without it, holding ArrowRight would be a request per keystroke.

### Focus goes back, except when it shouldn't

Escape and selecting a day both hand focus to the trigger, so the tab order
survives the popover. Dismissing by clicking outside does not: a mouse user who
clicked somewhere else did not ask to be sent back to the picker, and yanking
focus there would be the control arguing with them. Both halves are asserted.

### A bug in the a11y test, not the app

`every interactive element is reachable by keyboard` failed on the first run:
15 focusable elements, 14 reached. The picker's two arrows are icon-only, so
both had empty `textContent`, and the test's identity string collapsed them
into one `Set` entry. Both were always reachable.

The test now prefers `aria-label` over `textContent` when building that
identity. Worth recording because the failure looked exactly like a real
keyboard trap, and the fix was in the assertion — the kind of thing that gets
"fixed" by loosening the threshold if nobody reads it closely.

### Deliberate design choices

- Weeks run Monday-first. FotMob's convention, and the app is NBA-only so far
  rather than US-only by design; `monthGrid` is the one place it is decided.
- Cells outside the month are blank, not the neighbouring month's greyed days.
  A tap can then never land on a date the header is not naming.
- Today is a ring, selected is a fill, so the day that is both stays legible.
- Weekday headings show the narrow glyph and announce the long name. Seven
  columns of "Mon" do not fit 390px, and a bare "T" read aloud is a coin flip.
- The day buttons' accessible name is the full date alone, with the visible
  number `aria-hidden`. WCAG 2.5.3 still holds — the name contains the visible
  label — without a screen reader saying "4 Wednesday, 4 November 2026".

### Not done

- The e2e specs that exercise the calendar pin `?date=` to a fixed day rather
  than starting from today, because the month on show and the day they click
  have to be known in advance. The ones that only step a day still start from
  today and assert on "Yesterday"/"Tomorrow", which holds on any date.
- No visual baseline of the calendar open. The popover only exists after an
  interaction, and the visual suite is path-driven; the a11y suite gained an
  open-calendar scan, so the markup is covered even though the pixels are not.
- The mock provider still returns the same slate for every date, so picking a
  day proves the wiring, not the data.

### Flaky

None observed. The four games-feed visual baselines were regenerated for the
new control and reviewed; no other screen moved.

---

## Deploy — first production release (2026-11-03)

```
URL:      https://courtside-live.vercel.app  (live ESPN data)
Build:    Vite 451ms · 496 kB raw / 149 kB gzip JS · 33 kB CSS
Routes:   6 edge functions · upstream probe 43-52ms
Verified: 0 requests to any espn.com host from the browser, across
          feed, game detail, standings and health
```

M1's last acceptance criterion, open since the first commit.

### The setting that decides whether a deploy is real

`VITE_DATA_PROVIDER` is read through `import.meta.env`, so Vite inlines it at
build time. Deploy without it and the site serves mock fixtures — a simulated
game ticking off the visitor's clock — and the only thing that says so is the
footer reading "Sample data for demo purposes" instead of the ESPN
attribution. There is no runtime fallback and no warning. It was set to `espn`
across production, preview and development before the first build, and the
footer is now the fastest way to tell the two apart at a glance.

### Trunk moved to `main`

`main` already held everything through M8 — two merge commits ahead of
`feat/m1-foundation`, identical trees — so the switch was a default-branch
pointer change, not a rename. It had been quietly costing something: `ci.yml`
triggers pushes on `branches: [main]`, so push-CI had never once run on the
branch actually being developed. Only the PR trigger was ever firing.

### What the deploy surfaced

- **The edge cache works; the header looks like it doesn't.** Responses come
  back `cache-control: public, max-age=0` with the `s-maxage=12,
stale-while-revalidate=30` gone. Vercel consumes the CDN directives and
  strips them from the browser-facing header — `x-vercel-cache: HIT` on the
  repeat calls is the proof. `x-courtside-cache` still reads `miss` on those
  hits, correctly: the CDN served them without invoking the function at all.
- **Vercel typechecks `api/` a second time, with its own settings.** The build
  log carries ~25 TS2835 and TS2339 errors — `moduleResolution: node16`
  demanding `./espn.js` extensions, and `unknown` not narrowing in
  `respond.ts`. None are fatal and the functions deploy and run, but the log
  reads red. Vercel is not using `tsconfig.api.json`; `tsconfig.json` is a
  solution file with `files: []`, so it falls back to defaults.
- **The smoke suite needs two fixes before it can gate a deployment.** Run with
  `PLAYWRIGHT_BASE_URL`, 14 of 22 fail — all of them fixture-coupled, but two
  kinds. Most pin mock game IDs or the simulated clock. One is a harness bug:
  the "makes no requests to ESPN" spec allowlists `localhost` and `127.0.0.1`
  by hostname, so against a deployment the app's own font requests count as
  external. The assertion it means to make — no `espn.com` host — holds.
- **Node was floating.** `engines: { node: "22.x" }` landed in `package.json`,
  but the Vercel project had been created with its own default of 26.x. Pinned
  the project setting to match, so the deploy builds on the version CI tests.

### Not done

- Branch protection on `main` (also M4's open item). Push-CI now runs there, so
  `quality` and `e2e` are selectable as required checks.
- No `DATABASE_URL`. `/health` reports the cache as "not configured" at HTTP
  200, as designed; M6's last item stays open.
- Preview deployments sit behind Vercel Authentication, the platform default.
  Fine for review, but a preview URL is not shareable as-is.
- `/api/health` is unauthenticated, uncached (`no-store`) and probes ESPN on
  every request. On a public URL that is an amplifier pointed at a third party.

---

## M9 — Pre-game rosters (2026-11-05)

```
Tests:    455 vitest (+56: 362 src · 93 api/db/contract) · 114 e2e (+6) · 18 visual
          22 live contract (+4, scheduled)
Coverage: 89.8% statements, 79.5% branches (was 88.8 / 76.9)
Local:    unit 25.9s · e2e 79.3s
```

The Box score tab was a dead end before tip-off: two team chips and
`No box score yet.` Now the chips choose a roster, and each row carries the
player's season averages — jersey, name, position, PTS, REB, AST, FG%.

Bugs caught by tests:

- Nothing upstream, but the browser caught a CSS one the tests could not:
  `.roster__jersey` was losing a specificity fight with
  `.box-score th, .box-score td` (0,1,0 against 0,1,1), so jersey numbers sat
  right-aligned under a left-aligned `#` header and the extra width clipped the
  FG% column. Qualifying the selector with the element fixed both. Worth noting
  that `.box-score__player`'s `text-align: left` and `padding-left: 0` have
  been losing the same fight since M3 — the final-game table only looks
  left-aligned because the name column is sized to its widest name.

Flaky:

- None observed.

Notes:

- **A pre-game summary carries no roster and no player stats.** Verified
  against the live API while planning: `boxscore` holds only `teams`, there is
  no `rosters` key, and `boxscore.players` is empty. So this needed a new
  upstream endpoint — `teams/{id}/roster?enable=stats` on the web host, which
  already hosts the athlete endpoints. The `leaders` block on a pre-game
  summary was the near miss: it has season averages, but only for three
  players per team.
- **Rosters are not on `GameDetail`.** Bolting them onto the summary fetch
  would have cost every finished game two upstream requests for data it can
  never render. `getTeamRoster` is its own provider method, fetched from the
  tab, gated on `status === 'scheduled'`, and keyed by team so flipping the
  chips back is instant. A component test asserts a final game never calls it,
  with the stub left unimplemented so a regression rejects loudly.
- **Four averages, and only four.** PTS, REB, AST and FG% are everything the
  endpoint exposes, spread across two categories — REB under `general`, the
  rest under `offensive`. The normalizer flattens and reads by name.
- **No averages beats zeroed averages.** Two of Phoenix's 17 athletes send
  `statistics.splits` as an empty object. `seasonAverages` is left absent
  rather than filled with zeros, because a rookie who has not played and a
  player averaging 0.0 are different claims — they sort differently and they
  render differently (a dash, not `0.0`).
- **Shape facts pinned by the captured fixture**, not by assumption:
  `athlete.id` is a string, `jersey` is sometimes `null` rather than absent,
  and `positionGroups[].position` is always `null` so the schema leaves it out.
- `jsonResponse` pins `s-maxage=12` for every route, so the roster's 5-minute
  TTL only helps a warm instance. Inherited from `/api/teams` (24h) and
  `/api/player` (60s), which have the same mismatch. Recorded, not fixed —
  giving the shared helper a TTL parameter is its own change.
- The proxy returns ESPN's raw roster, ~385 kB for 17 athletes. Normalizing
  server-side would shrink it a lot but would put domain mapping outside
  `src/data/`. Left as a trade-off to revisit if the payload starts to matter.
- **First e2e spec to visit a scheduled game detail page at all.** Both
  `mock-sched-*` fixtures had been reachable but unvisited since M3.
- No new visual baseline. `@visual` is excluded from CI, baselines are macOS
  only, and `test:visual:update` rewrites every file — not worth the churn on
  this change. The existing `game-boxscore` baseline points at the final game
  and was confirmed unmoved.

### Not done

- Mock roster fixtures exist only for `cle`, `mil`, `phx` and `sac` — the four
  teams that can appear in a `pre` fixture. Any other team throws
  `No roster fixture for team <id>`, deliberately. A new scheduled fixture
  needs a roster added alongside it.
- The roster links each name to `/player/<id>`, but mock `players.json` still
  holds only `tatum` and `brunson`, so those links dead-end under the mock
  provider. Pre-existing — the final-game box score has the same gap.

## M9.1 — Jersey numbers in the played box score (2026-11-05)

```
Tests:    462 vitest (+7: 369 src · 93 api/db/contract) · 118 e2e (+4) · 18 visual
          23 live contract (+1, scheduled — not run locally)
Coverage: 89.8% statements, 79.6% branches (was 89.8 / 79.5)
Local:    unit 11.6s · e2e 32.0s · visual 20.0s
```

M9 gave the pre-game roster a leading `#` column. The box score it hands over
to at tip-off still had none, so the same table lost a column the moment the
game started. `PlayerStatLine` now carries `jerseyNumber` and both tables read
the same from the first column across.

Bugs caught by tests:

- None. The change is one field carried end to end, and every layer that had
  to learn about it — domain schema, mock fixture, builders — failed loudly
  until it did. `mockProvider.test.ts` parsing the sim detail against
  `gameDetailSchema` is what caught `details.json` before anything rendered.

Flaky:

- None observed.

Notes:

- **ESPN already sends it.** `boxscore.players[].statistics[].athletes[]
.athlete.jersey` was in the captured response all along and simply was not
  read. Adding it to the schema moved one line in `contract/snapshots/
summary.json`, which is the diff worth reviewing.
- **Nullish, like the roster's.** The roster schema learned in M9 that ESPN
  sends `jersey: null` rather than omitting it. The summary's is typed the
  same way for the same reason, even though all 23 athletes in the captured
  fixture carry one.
- **Empty, not a dash.** A missing stat is dashed on the roster because zero
  would be a false claim. A missing jersey is not a claim at all, so the cell
  is left blank. Covered both ways in `BoxScoreTab.test.tsx`.
- **`'00'` is why the field is a string.** Kuminga's number in the mock
  fixture, and a component test pins that it survives as typed rather than
  being normalized to `0`.
- **One CSS rule, not two.** `.roster__jersey` became `.box-score__jersey` and
  is now shared by both tables. It keeps the element qualifier M9 gave it for
  the specificity reason recorded above.
- **The `Player` header is right-aligned now**, because `.box-score thead
th:first-child` matches `#` instead. That is exactly what the pre-game
  roster has looked like since M9, so the two tables agree — but it is a
  visible change to the played box score, not a no-op.
- **The `game-boxscore` mobile baseline was already stale.** M9 recorded it as
  "confirmed unmoved"; it was not. The stored PNG dates from 2026-11-03
  (`3789532`) and thirteen commits touched `src/features/game/` after it,
  including M9's own chip reorder and the Game Leaders redesign that dropped
  `· Away` / `· Home` from the header. Regenerating it for this change
  silently absorbed all of that. The desktop baseline still passes only
  because `maxDiffPixelRatio: 0.02` covers the difference, so it is stale too
  and was left alone.

### Not done

- The other 16 visual baselines were not regenerated. They are stale by the
  same thirteen commits, and a full `test:visual:update` is its own change —
  18 binary files that would bury a one-field diff.
- The extra column pushes a stat off a 390px viewport; `.panel__scroll` makes
  it scrollable, as it already did for the roster's seven columns. Not sized
  down, because a narrower `#` would stop matching the roster.
- `.box-score__player`'s `text-align: left` is still losing its specificity
  fight, so names in both tables sit right-aligned against the rule's intent.
  Recorded in M9, unchanged here — fixing it moves every name in two tables
  and belongs in its own diff.

## M9.2 — Pre-game season averages (2026-11-06)

```
Tests:    477 vitest (+15: 384 src · 93 api/db/contract) · 124 e2e (+6) · 18 visual
          24 live contract (+1, scheduled — exercised by hand against the live slate)
Coverage: 89.9% statements, 79.9% branches (was 89.8 / 79.6)
Local:    unit 25.5s · e2e 26.9s · visual 11.9s
```

Before tip-off the Summary tab showed a panel headed `Team Stats` with two rows
in it: Field Goal % and 3-Point %. It now shows eight season averages under
`Season Averages`, with each side's streak and last-ten record ruled off above
them.

Bugs caught by tests:

- None. This was a bug the tests could not catch, because nothing asserted the
  pre-game panel at all — `GameDetailPage.test.tsx` covered the linescore and
  the empty state, `GameLeaders.test.tsx` covered the leaders, and the stat
  comparison had no test of its own at any level. Two rows where eight belong
  is exactly the failure a missing assertion hides: nothing throws, nothing
  parses wrong, the panel just quietly says less than it should. The gap is
  closed from both ends now — `SummaryTab.test.tsx` and two e2e specs.

Flaky:

- None observed.

Notes:

- **`boxscore.teams[].statistics` means two different things.** After tip-off
  it is that game's stats; before it, the team's season averages, plus
  `streak` and `Last Ten Games`. Same key, same array shape, disjoint names —
  the only two that appear in both sets are `fieldGoalPct` and
  `threePointFieldGoalPct`, which is precisely why the pre-game panel rendered
  two rows and no error. The normalizer's "a stat ESPN did not send is
  omitted rather than rendered as a zero bar" guard, added in M3 to be
  careful, was silently eating ten fields.
- **M9's note was right about players and wrong by implication.** It recorded
  that a pre-game summary "carries no roster and no player stats", which is
  true and is why `getTeamRoster` exists. It did not say that the same payload
  is carrying _team_ season averages, because the search was for player data.
  Worth remembering: "endpoint X has nothing for us" is a claim about the
  question asked, not about the payload.
- **The state decides, not the names.** `normalizeEspnSummary` picks the label
  set from `game.state.status`, not from which names happen to be present.
  Sniffing would be more tolerant of a mid-game payload that carries both bags,
  but tolerant of the wrong thing — a panel headed `Season Averages` showing
  played stats is worse than a panel with no rows.
- **Form is not a `TeamStat`.** `TeamStat.awayShare` is required and always
  sizes a bar. "W5" and "8-1" have no magnitude to split, so they are
  `TeamFormLine` on a separate `GameDetail.teamForm` field rather than a
  `TeamStat` with an optional share. One more field, but the invariant that a
  share always means a bar survives.
- **The bars size by magnitude, not by goodness.** On Points Allowed and
  Turnovers the longer bar belongs to the worse team. Inverting those two and
  not the rest would make the panel harder to read, not easier, and the live
  panel has treated Turnovers this way since M3. Left consistent, recorded
  here rather than fixed.
- **No schema change, so no snapshot churn.** `espnTeamStatSchema` is
  `{ name, displayValue, label?, abbreviation? }` and already parsed the
  pre-game bag. `contract/snapshots/summary.json` is untouched; the new
  contract test asserts the eight names have not moved, the same way the
  roster suite asserts its four.
- **Checked against the whole slate, not one game.** All nine scheduled games
  on 2026-11-06 carry all ten names on both teams. The captured fixture is one
  of them, PHI @ CLE.
- **`Last Ten Games` has spaces in its `name`.** Every other name in the array
  is camelCase. Recorded in the fixtures README.

### Not done

- No visual baseline for the pre-game summary. The existing `game-summary`
  screen is the live sim game and is unaffected; adding a scheduled screen
  means a new macOS-only PNG, and the 18 existing baselines are already stale
  by M9.1's reckoning. It belongs with a full regeneration, not here.
- `avgBlocks` and `avgTeamTurnovers` come through on the wire and are dropped.
  Eight is the cap the panel was designed to, and `avgTotalTurnovers` is the
  turnover number that matters.
- The sim game never has a `scheduled` state — it is live or final at every
  offset — so the pre-game panel has no simulated-clock coverage. The two
  static `mock-sched-*` fixtures carry it instead.

---

## M9.3 — Player ratings in the box score (2026-12-09)

```
Tests:    524 vitest (+47: 431 src · 93 api/db/contract) · 136 e2e (+12) · 18 visual
Coverage: 90.3% statements, 80.6% branches (was 89.9 / 79.9)
Local:    unit 13.0s · e2e 60s · visual 21.1s
```

Every row of a live or finished box score now carries a 1.0–10.0 rating: a
coloured pill pinned to the right edge of the table, orange below 6.0, green at
or above it, cyan with a star for the best player in the game.

### The formula is two decisions, not one

Game Score is a volume statistic. Feed it straight into a scale and a bench
player who played eleven good minutes rates below a starter who played
thirty-four ordinary ones, because the starter simply had more time to
accumulate. That is not what a rating means to a reader.

So the mapping is in two parts. Game Score summarises the line; then it is
judged against what those minutes should have produced — a league-average
player generates about 0.40 Game Score per minute, so `surplus = GmSc − 0.40 ×
MIN`. A quiet ten minutes and a quiet thirty-four both land near average, which
is correct, and minutes become a real term in the rating rather than a tiebreak
dressed up as one.

### Why a logistic rather than a table of anchor points

The first attempt was a piecewise-linear interpolation through hand-picked
anchors. It hit every anchor exactly, which is its appeal, and it was wrong at
both ends: the bottom segment was steep enough to rate a quiet bench night 3.3,
and the top needed a clamp, which piles every great game onto 10.0.

A logistic has no ends to get wrong. It asymptotes to 1 and 10, so no stat line
— a 70-point game, a 60-turnover one — can leave the scale or stack up on a
boundary, and the curve is naturally steepest in the middle where the ratings
actually have to discriminate. Two constants replace nine anchor points:

```
rating = 1 + 9 · logistic(surplus / 8.8 + 0.452)
```

`0.452` is not a magic number — it is `logit((6.5 − 1) / 9)`, derived in the
module from `AVERAGE_RATING`, so the constant that decides where an ordinary
night lands is spelled as 6.5 rather than hidden in a curve offset.

The anchors are pinned by tests rather than described in a comment: an
ordinary rotation night 6.4, a strong starter 8.5, a 40-point triple-double
9.6. Changing `SPREAD` has to come through those tests and be argued for.

### Deliberate design choices

- **Two departures from published Game Score, both recorded in the code.**
  Total rebounds are weighted 0.5 rather than split 0.7 offensive / 0.3
  defensive, and there is no personal-fouls term. Neither stat is in
  `PlayerStatLine`, and inventing one is worse than dropping it.
- **Player of the Game is the game's, not each team's.** The box score shows
  one side at a time, so a star picked per team would award two in the same
  game. `pickPlayerOfTheGame` takes the whole `BoxScore`, and ties break on
  unrounded rating, then points, then id — the same fixture always names the
  same player, whichever side is on show.
- **A minutes floor, not a brave number.** Under five minutes Game Score is
  noise; one lucky three would read as 9.8 in the first quarter. Those rows
  dash out and are ineligible for the star. `calculatePlayerRating` itself
  stays pure and total — a zero line rates 6.5, which is arithmetically right
  and completely meaningless, and is exactly why `isRated` is a separate
  question from `calculatePlayerRating`.
- **Colour is decoration, never the message.** The number carries the value and
  the band repeats it, so nothing depends on telling cyan from green. Player of
  the Game is the exception — colour and a star are all it has visually — so it
  also carries text only a screen reader reads.
- **Required fields, not optional ones.** `freeThrowsMade`, `steals`, `blocks`
  and the rest are required on `PlayerStatLine`. In a played box score a zero
  is the truth; a player who stole nothing really did steal nothing. That is
  unlike `plusMinus`, which is genuinely absent before a player appears.

### What the tests and the browser caught

- **The ninth column fell off the phone.** Everything passed, and the first
  screenshot showed `RTG` sitting off the right edge behind a horizontal
  scroll — the headline feature of the milestone, hidden. The column is now
  `position: sticky; right: 0` with the panel's own background, so the stats
  scroll underneath it. No test would have found this; looking at it did.
- **`overflow-x: auto` clips both axes.** The explainer was first built inside
  the `<th>`, which sits in `panel__scroll`. Per spec, `visible` on the other
  axis computes to `auto` when one axis is not visible, so the popover was
  clipped by the very container that lets the table scroll sideways. The panel
  is now rendered outside it, which is why `RatingInfo` takes a render prop
  instead of being a plain component: trigger and panel cannot be siblings.
- **The lint rule caught a bad hook shape.** The first fix returned refs from
  `useRatingInfo()` and read them in `BoxScoreTab`; `react-hooks/refs` rejected
  every property read. It was right to — the refs had no business leaving the
  component that owns them.
- **`allInnerTexts()` sees visually-hidden text.** The e2e assertion that every
  pill reads as `/^\d+\.\d$/` failed on exactly one row: the starred one, whose
  innerText also carries `Player of the game`. `.visually-hidden` clips, it
  does not hide.

### Not done

- **The explainer runs past the fold on a phone.** It opens below a table
  header that is already ~540px down the page, so on a 390×844 viewport about
  40% of the panel needs a scroll to reach. Capping its height would not help —
  the problem is where it starts, not how tall it is. The e2e test asserts the
  last band is reachable rather than that the whole panel is in view, which is
  the honest assertion for a popover.
- **No per-team rating average or team rating.** FotMob shows one; it needs a
  design decision about whether to weight by minutes, and it is not what the
  milestone asked for.
- **The rating does not appear on the Summary tab's top performers or stat
  leaders.** Those panels show a stat line each and could carry a pill, but the
  milestone's scope was the box score.
- **No contract test for the four new columns.** They are read by label from
  `boxscore.players[].statistics[].labels`, which is a `string[]` the schema
  already parses, so there is no schema change and no snapshot churn. A live
  assertion that `STL`, `BLK`, `TO` and `FT` are still in that array belongs
  with the next contract pass.

---

## Flaky under load: assorted timeouts (first seen 2026-12-10)

Found during M10, in a full `test:unit` run that had nothing to do with the
work in progress.

The first symptom was `db/validations.test.ts > a corrupted score > is caught
by final_score_matches_quarters` failing about one run in ten. The initial
guess written here was a PGlite race, seeding rows and reading them straight
back. **That guess was wrong**, and the correction is the useful part.

Repeating the full suite produced a _different_ failing test almost every
time — `GameRow`, `HealthPage`, `DatePicker`, `BoxScoreTab`,
`GameDetailPage` — with no overlap between runs, and every failure was
`Test timed out in 5000ms` rather than an assertion. That is not five flaky
tests; it is one flaky environment. The machine was carrying a load average
of ~14 with about 75 MB of free memory at the time, and no stray vitest
processes of our own. Vitest also reports creating a jsdom environment 43
times, ~74 s in total, which is 41% of the tracked run time and the thing
most exposed to a loaded box.

**No test was changed and nothing was quarantined.** The suite passes
cleanly when the machine is not saturated. Recorded per TEST_PLAN §9 because
"it went green on the retry" is exactly the reasoning that rule exists to
stop, and because the first diagnosis being wrong is worth more to the next
reader than the symptom.

Two things were ruled out before settling on load. The 450 KB by-team
fixture added in M10 is the largest in the repo and is imported by two test
files, so it was the obvious suspect: excluding those two files and then
running the whole suite including them made no difference. And once the
machine settled to a load average of 7-10, three consecutive full runs came
back 697/697 with no retries and no changes.

If this starts happening in CI rather than on one busy laptop, the lever is
the default 5 s `testTimeout`, or vitest's own suggestion of
`pool: 'vmThreads'` to stop rebuilding jsdom 43 times — not per-test retries.

### Process note

The run that found it was also a near miss. The gate was chained as
`npm run test:unit 2>&1 | grep -E "Tests " && git commit`, and `grep` exits 0
whenever it matches a line — including the line reporting two failures. The
commit went through on a red suite. The tree was green when re-checked and
the commit stands, but the lesson is to gate on the exit code of the test
command itself, never on a pipeline ending in `grep`.

---

## Upstream drift: a pre-game summary no longer carries team records (2026-12-10)

Found by the live contract suite while adding the M10 endpoints to it — the
suite doing exactly the job it exists for, on an endpoint this milestone does
not touch.

`contract/espn.contract.ts > ESPN summary > still sends the record key in
singular form, or the plural one we also accept` now fails. Checked by hand
against event 401909456 (BOS v SA, state `pre`): each competitor carries
`id, uid, order, homeAway, team, possession` and **neither `record` nor
`records`**. A finished game still carries them.

**User-visible effect:** before tip-off, the game detail header shows no
team records. It degrades rather than breaks — `record` is optional on
`TeamRef`, so `overallRecord` returns undefined and the chip is simply
absent — which is why nothing else noticed.

**Deliberately not fixed in the M10 branch.** It is M3/M9 territory, and the
fix is a design decision rather than a test tweak: either relax the
assertion to pre-game-only and accept a header without records, or join the
standings for them the way the team page header already does. Both are real
choices and neither belongs in a branch about team pages.

The contract suite is scheduled and off the PR path, so this reds no merge —
but it will red every scheduled run until someone picks it up, which is the
one failure mode that trains people to ignore a suite.

All thirteen of the new M10 contract assertions passed against live ESPN in
the same run.

---

## M10 — Team page (2026-12-11)

Route, five tabs, favorites and toasts, shipped as two stacked PRs: the data
layer first with no layout attached, then the page on top.

**Tests:** 784 unit and component, up from 524 — 260 added. 184 e2e across
two viewports, up from 150. 42 axe scans, up from 30. 14 visual snapshots
added, 0 changed. Smoke 38 tests in 35s, inside the two-minute budget. Full
e2e 54s locally.

### What ESPN does not have

Four of the seven rows on the Stats tab do not exist upstream — no
offensive, defensive or net rating, and no pace — and neither does a league
rank, since ESPN's `ranks` array is division ranks, 1-5. Both gaps close
because the by-team endpoint returns the whole league in one response, so
the ratings are computed per team and then ranked against each other. The
derivation is in `docs/M10-team-page.md`.

The formula was written down wrong first. Rating the offence against the
team's own possession estimate and the defence against the opponents' reads
Boston's net as 7.42, when they actually outscored opponents by 8.75 per 100. The whole of that gap is the choice of denominator. One shared estimate
makes net rating exactly the point differential per 100, which is what a
reader takes it to mean, and a test asserts that identity rather than
describing it.

### Bugs found by looking rather than by testing

- **The feed restructure collapsed a column, invisibly.** Giving the row a
  stretched game link made it a third item in a two-column grid: the status
  moved into the teams' column and the team-name track went to zero width.
  Every test still passed — the names were in the DOM, just 0px wide. Only
  the screenshot showed it. The link is absolutely positioned now, and the
  visual baselines confirm the restructure changed no pixels.
- **Twenty-nine teams showed a fixture detail as an error.** Opening any
  team without a written squad read "Could not load team leaders. No roster
  fixture for team nyk". `getTeamRoster` threw for a known team with no
  fixture — right in M9, when only teams in a scheduled game needed one, and
  wrong once every team had a page. It now returns an empty roster for a
  known team and throws only for an unknown id, and the gap the throw really
  guarded is a fixture-integrity test that fails in CI instead.
- **The leader cards rendered scrambled** because `SummaryTab.css` already
  defines `.leaders__link`, `.leaders__stat`, `.leaders__name` and
  `.leaders__value`, and this app has no CSS modules. Rather than fix the
  four by hand, every class the milestone introduced was scanned against
  every other stylesheet; those four were the only real hits and
  `.team-stats` against their `.team-stats__row` was a near miss worth
  removing too.

### Deliberate design choices

- **Gold on a gold team is 1.06:1.** The follow control would have been
  invisible on Indiana. Controls over the team-coloured header sit on a
  scrim token; at 50% the gold clears AA on all 30, worst case San Antonio's
  grey at 5.1:1. A small, deliberate departure from the mockup, which draws
  the pill as gold on transparent — fine on Celtics green and nowhere else.
- **Header text reaches 3:1, not 4.5:1, and cannot do better.** Atlanta and
  Portland red and Brooklyn grey fail 4.5:1 against white _and_ near-black.
  No text colour fixes that; only changing the background would, and the
  background is the team's. So nothing smaller than large text sits directly
  on the team colour — the chips carry their own scrim, which is what the
  design already did. The step-1 acceptance criterion promised AA outright
  and was corrected.
- **`Team` carries no streak.** The header chip derives it from the schedule
  the Form panel is already reading, so the two cannot contradict each
  other — and ESPN's own `streak` is a bare number whose sign for a losing
  run has never been observed.
- **Favorites are not a `DataProvider` method**, for the same reason
  `/api/health` is not one: user state, not league data. A mock favorites
  list would not stand in for anything.
- **The toast host keeps an empty `role="status"` mounted**, so an
  announcement is never inserted into a region that did not already exist.
  The cost is that a bare `getByRole('status')` is now ambiguous; the
  loading regions are named in their Page Objects instead, which makes those
  assertions say what they always meant.

### Not done

- **News thumbnails are live-only.** The mock carries none, because an
  external image URL would break the rule that a fresh clone works with no
  network. The design shows them and the ESPN provider supplies them.
- **Injury rows do not link to players.** The league injuries payload
  carries no `athlete.id`.
- **A pre-game summary no longer carries team records.** Found by the
  contract suite while adding M10's endpoints, on an endpoint this milestone
  does not touch. Game detail headers show no record before tip-off. Written
  up above and left for its own change, since the fix is a design decision.

### Flaky

The suite went red three times mid-milestone with a different test each
time, always a 5s timeout rather than an assertion. It was machine load, not
the tests — see the entry above, including the first diagnosis being wrong.

`claude-review` also failed once on the part-2 PR and passed on re-run with
no findings. Not a test, but recorded for the same reason TEST_PLAN §9 asks
for: it went green on a retry, and that is the sentence that should never
pass unremarked. It errored after six turns in eleven seconds with
`permission_denials_count: 2`; the CI log prints only the init and result
objects, so which tool was denied is not recoverable from it. The same job
passed on the part-1 PR. If it recurs, the thing to check first is whether
the bot is trying to read the binary PNG snapshots this PR adds.

---

## Team links removed from the feed and the game header (2026-12-14)

M10 gave three entry points to the team page: the standings table, each team
name in a feed row, and each crest in the game detail header. Two of those
are now gone. A feed row has one destination — the game — and the detail
header identifies the two sides rather than offering a way out of the game
you just opened. The standings table and the Following list keep their links.

**Tests:** 783 unit and component, down from 784 — two GameRow link tests
replaced by one asserting a row has exactly one `<a>`. The two e2e tests that
clicked through from the feed and the header became assertions that no
`a[href*="/team/"]` exists in `.game-row` or `.game-header`, behind new Page
Object locators rather than raw selectors. 28 visual snapshots passed
unchanged, which is the useful result: the names were already styled by
`.game-row__name` and `.game-header__team-name`, so dropping the anchors
moved nothing but the hover underline.

### Why this is a simplification, not a regression

The nested-link problem R17 was written for came from wanting a link inside
a link. The fix at the time was the stretched-overlay row: the game link
absolutely positioned across the row, the team names raised above it with
`z-index`. With no team links left, the raising goes away and the overlay is
just an overlay. `.game-row__team-link` and `.game-header__team-link` are
deleted, and the comments explaining why links sit as siblings are gone with
them. The row is now a single tab stop.

---

## The game header crest links to the team page again (2026-12-14)

Reverses half of the change above. The feed row keeps its single
destination, but the two crests in the game detail header are links once
more: logo and name inside one `<a>`, so the whole crest is the target
rather than just the word under it. The logo is `aria-hidden`, so the link's
accessible name is the team name alone and each crest reads as one link, not
two.

**Tests:** 784 unit and component, up from 783 — one added asserting both
crests carry the right `href` and that the logo rides inside the link. The
e2e assertion that the header holds no team link became two: a click on the
crest, and a click on the logo half specifically, which is the part a
name-only link would silently drop. 28 visual snapshots passed unchanged.

### Why the earlier reasoning was wrong about the header

The removal argued that a header should identify the two sides rather than
offer a way out of the game just opened. That argument was always weaker for
the header than for the feed: a feed row's job is to be a target, so a
second one inside it competes, while a detail header is a place a reader
arrives and reads. Nothing wraps it, so nesting was never the risk here —
the only reason the crest had a `z-index` and the row did not.
