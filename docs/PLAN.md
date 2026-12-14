# Courtside — Delivery Plan

Milestones ship one at a time, each on its own branch and PR. A milestone is done when
every acceptance criterion below is demonstrably true, CI is green, and `docs/NOTES.md`
has been updated.

Legend: ☐ not started · ◐ in progress · ☑ done

---

## M1 — Foundation ☑

Docs, scaffold, theme, app shell, mock data layer, first tests, CI, deploy.

**Acceptance criteria**

- ☑ `CLAUDE.md`, `docs/PLAN.md`, `docs/TEST_PLAN.md`, `docs/NOTES.md`, and `README.md`
  exist; the README carries the ESPN disclaimer.
- ☑ `npm install && npm run dev` works from a clean clone with no network access to any
  sports API and no environment variables set.
- ☑ Design tokens are defined once in `src/styles/tokens.css`; no hardcoded color values
  exist anywhere else in `src/`.
- ☑ Bottom nav shows Games, Standings, Following, and News; tapping each navigates to its
  route; the active tab is styled with the accent color and carries `aria-current="page"`.
- ☑ Direct navigation to every route works (no 404 on refresh or deep link).
- ☑ `DataProvider` is defined in `src/data/provider.ts` with `getGames`, `getGame`,
  `getStandings`, `getPlayer`, and `getPlayByPlay`.
- ☑ `getProvider()` returns MockProvider unless `VITE_DATA_PROVIDER=espn`.
- ☑ No type imported from outside `src/data/` describes a provider's wire format.
- ☑ Mock fixtures cover scheduled, live, halftime, final, and overtime games.
- ☑ The simulated live game's state is a pure function of an injected clock; passing a
  clock past the end of its timeline yields status `final`.
- ☑ `?simOffset=<ms>` shifts that clock and `?simTime=<epoch ms>` pins it outright;
  `VITE_SIM_OFFSET` and `VITE_SIM_TIME` do the same at build time.
- ☑ At least one Vitest unit test, one RTL component test, and one Playwright smoke test
  (via a Page Object) pass locally.
- ☑ Playwright runs a desktop project and a 390×844 mobile project.
- ☑ CI runs typecheck, lint, unit tests, and Playwright on every PR, and uploads the HTML
  report and traces as artifacts.
- ☑ The app is deployed and reachable at a public URL; PRs get a preview URL.
  Production is <https://courtside-live.vercel.app>, serving live ESPN data. Preview
  deployments carry Vercel Authentication, so their URLs open for the project owner and
  prompt a login for anyone else.

---

## M2 — Proxy, EspnProvider, Games feed ◐

The first real data, behind a serverless proxy, rendered as the Games feed.

**Build order (revised 2026-11-02).** The feed UI comes first, built entirely against
the MockProvider — including the live game that already ticks. That puts a real screen
in front of us with no API risk, and because the proxy and `EspnProvider` sit behind the
same `DataProvider` interface, swapping in live data afterwards changes no component.
Deliverables below are unchanged; only their order is.

1. Date strip, filters, game cards, grouping — all on mock data.
2. Serverless proxy, Zod validation, caching.
3. `EspnProvider`, fixture capture, polling against real data.

**Acceptance criteria**

- ☑ A Vercel function under `api/` proxies ESPN scoreboard, summary, and standings.
- ☑ Responses are cached 10–15s; a second request inside that window does not hit ESPN.
- ☑ Responses are validated with Zod; a validation failure logs the specific field path
  that broke and returns a typed error rather than throwing raw.
- ☑ The browser makes zero requests to any `espn.com` host — verifiable in the network tab
  and asserted by an e2e test.
- ☑ `EspnProvider` implements `DataProvider` and normalizes into the same domain types the
  MockProvider produces; swapping providers changes no component code.
- ◐ Real ESPN responses captured as fixtures with the capture date recorded. Final and
  scheduled are done; **the live capture is still outstanding** — no NBA game was in
  progress when these were taken. Run `npm run capture:espn` during a game to close it.
- ☑ The feed has a date picker — prev/next day arrows either side of the current date,
  which opens a month calendar; selecting a date loads that date's games and updates the
  URL. (Shipped in M2 as a five-day strip; replaced by the picker in M8.)
- ☑ Filters All and Live work; the Live chip shows an accurate count.
- ☑ Games are grouped as live, then final, then scheduled, under a league header.
- ☑ TanStack Query polls every 15s while a game is live and stops when none are.
- ☑ Loading, empty (no games on this date), and error states each render deliberately.

---

## M3 — Game detail ☑

**Acceptance criteria**

- ☑ Tabs Summary, Box score, Plays, and Shots are reachable; the active tab is reflected in
  the URL and survives a refresh.
- ☑ The header shows both teams, logos, records, score, and live period plus clock.
- ☑ The linescore renders all played periods including overtime, and each team's quarter
  values sum to its displayed total.
- ☑ Team stat comparison renders paired bars for the stats in the design.
- ☑ Box score lists both teams' players with per-player stat lines, scrollable on mobile.
- ☑ Play-by-play is ordered newest first and labels scoring plays distinctly.
- ☑ A live game's detail view updates on the same 15s poll.
- ☑ Shots tab is present; if shot data is unavailable it shows an explicit empty state
  rather than a blank panel.

---

## M4 — Quality pass ◐ (two items need repo access)

Test-first was paused after M1 (see `docs/NOTES.md`), so this milestone now carries the
catch-up as well as the new quality tooling. It is the gate where CI starts blocking.

**Acceptance criteria**

- ☑ Coverage is backfilled for everything shipped in M2, M3, and M5: unit tests for new
  logic, component tests per rendering state, e2e for each user journey.
- ☐ Branch protection on `main` is enabled and requires the `quality` and `e2e` checks.
  _(Repo setting — needs doing in GitHub, not in code.)_
- ☑ `CLAUDE.md` drops the paused-testing note and restores "every feature ships with
  tests" as a standing rule.
- ☑ axe scans run against Games, Game detail, Standings, and Player with zero serious or
  critical violations.
- ☑ Keyboard-only navigation reaches every interactive element with a visible focus ring.
- ◐ Visual regression snapshots exist for the main screens at both viewports and fail on
  unintended change. macOS baselines are committed and enforced locally; the CI run
  excludes them until Linux baselines exist. Run the `visual-baselines` workflow, download
  the artifact, and commit it to finish this.
- ☑ Tests are tagged `@smoke` and `@regression`; `npm run test:e2e -- --grep @smoke`
  completes in under two minutes.
- ☑ CI reports flaky tests (retried-then-passed) distinctly from failures.
- ☑ Test IDs in `docs/TEST_PLAN.md` map to real test names, and the traceability table has
  no unfilled rows for shipped features.

---

## M5 — Standings and Player ☑

**Acceptance criteria**

- ☑ Standings has East and West tabs with team, W, L, PCT, GB, and streak columns.
- ☑ Seeds 1–6 are marked as playoff and 7–10 as play-in, with a legend, and the marking is
  conveyed by more than color alone.
- ☑ Rows are ordered by the same rule the source uses, and GB is correct relative to the
  conference leader.
- ☑ Player page shows the season-average tiles, recent-games chart, game log, and shooting
  splits. Splits are FG / 3PT / FT rather than the design's by-court-zone breakdown —
  zones need per-shot coordinates and ship with the shot charts.
- ☑ Navigating from a box score row to that player's page works.

---

## M6 — Contract tests and cache ◐ (one item needs a database provisioned)

**Acceptance criteria**

- ☑ A contract suite validates live ESPN responses against the stored schemas and fails with
  the offending field path when ESPN changes shape.
- ☑ Schema snapshots are committed and versioned; a diff is reviewable in a PR.
- ☑ The contract suite runs on a schedule, separately from the PR suite, so upstream drift
  never breaks an unrelated PR.
- ◐ A Postgres cache (Supabase or Neon) stores fetched games and standings. The write-through
  path, migration, and driver seam are done and covered against real Postgres (PGlite) in
  CI. **No instance is provisioned yet** — set `DATABASE_URL` in Vercel and run
  `npm run db:migrate` to finish it. Until then the proxy skips the write, by design.
- ☑ SQL data-validation tests assert each final score equals the sum of its quarters, and
  that standings GB math is consistent with W/L.
- ☑ A deliberately corrupted row makes those validation tests fail.

---

## M7 — Observability and polish ☑

**Acceptance criteria**

- ☑ `/health` shows proxy status, cache age, and the last schema validation result, from
  `/api/health`. Sentry was not added: the health route answers the same questions from
  inside the deployment, with no third-party account in the setup instructions.
- ☑ Lighthouse mobile scores ≥ 90 for performance, accessibility, and best practices —
  gated by `npm run lighthouse` on three screens, median of three runs.
- ☑ Skeleton loaders replace layout-shifting spinners on the main screens.
- ☑ The README shows screenshots, the architecture, the test strategy, and live metrics.

---

## M8 — Date picker ☑

**Acceptance criteria**

- ☑ The feed's date control is a bar: prev/next day arrows either side of the current
  date, which reads "Today", "Yesterday" or "Tomorrow" where that is clearer than a date.
- ☑ The current date opens a month calendar; picking a day loads it and closes the popover.
- ☑ The calendar pages by month without loading a day, and never skips a short month.
- ☑ Full keyboard support: arrows by day and week, Home/End by week, PageUp/PageDown by
  month, Enter to select, Escape to dismiss, with focus handed back to the trigger.
- ☑ The grid holds one tab stop, not one per day, so it cannot bury the rest of the page.
- ☑ No serious or critical a11y violations with the calendar open.

---

## M9 — Pre-game rosters ☑

**Acceptance criteria**

- ☑ Before tip-off the Box score tab lists every player on the selected team's roster
  with their season averages, instead of "No box score yet."
- ☑ The team chips choose which roster is shown; it is fetched lazily and only for the
  side on show, so a finished game makes no roster request at all.
- ☑ A player with no games played yet reads as a dash in every stat column, never a zero.
- ☑ The roster reads best scorers first, and the order is deterministic on a tie.
- ☑ Loading, failure, and empty each render deliberately; a roster failure does not take
  the rest of the game page down with it.
- ☑ The new ESPN endpoint is proxied, Zod-validated, cached, and under contract snapshot.
- ☑ No serious or critical a11y violations on the pre-game roster.

---

## M9.1 — Jersey numbers in the played box score ☑

**Acceptance criteria**

- ☑ A live or finished box score leads with the same `#` column the pre-game roster
  does, so the table does not lose a column at tip-off.
- ☑ The number comes from the provider, carried on `PlayerStatLine` end to end, and is
  a string — `00` stays `00`.
- ☑ A jersey the source omits or nulls leaves the cell empty rather than dashed or
  zeroed; a missing jersey is not a claim about the player.
- ☑ The summary's `jersey` field is under contract snapshot and asserted by the live
  suite.

---

## M9.2 — Pre-game season averages ☑

**Acceptance criteria**

- ☑ Before tip-off the Summary tab compares eight team season averages, headed
  "Season Averages", instead of the two played-game percentages that happened to
  survive the played-stat filter.
- ☑ Current streak and last-ten record sit above the averages as a form pair, rendered
  without comparison bars because a record has no magnitude to split.
- ☑ A live or finished game is unaffected: the same panel still reads "Team Stats" and
  still shows that game's played stats.
- ☑ Which stat set to read is decided by the game's state, not by sniffing stat names,
  so an unexpected payload yields no rows rather than a mislabelled panel.
- ☑ A stat the source omits is left out rather than rendered as a zero bar, and the tab
  still falls through to its pending message when there is nothing at all.
- ☑ The pre-game stat names are pinned by a captured fixture and asserted by the live
  contract suite.
- ☑ No serious or critical a11y violations on the pre-game summary.

---

## M9.3 — Player ratings in the box score ☑

**Acceptance criteria**

- ☑ Every row of a live or finished box score carries a 1.0–10.0 rating in an `RTG`
  column, computed from that stat line alone.
- ☑ The rating is Game Score judged against the minutes played, so a short stint is
  neither flattered nor punished for being short. An ordinary rotation night reads about
  6.5, a strong starter 8.5, a 40-point triple-double 9.6; those anchors are pinned by
  tests, not described.
- ☑ The scale is total: no stat line, however extreme, produces a number outside
  1.0–10.0, and neither end piles up on a clamp.
- ☑ The pill is orange below 6.0, green at or above it, and cyan with a star for the
  best player in the game — chosen across both teams, so switching the team chip can
  never show two stars or move the award.
- ☑ Under five minutes the rating shows a dash rather than a number, and that player
  cannot be player of the game.
- ☑ The `RTG` header opens an explainer giving the formula, the scale and the bands. It
  is dismissed by Escape, by a press outside, or by the trigger; Escape returns focus.
- ☑ The rating column stays pinned to the right edge while the other stats scroll under
  it, so the ninth column is never the one a reader has to go looking for.
- ☑ Free throws, steals, blocks and turnovers are carried on `PlayerStatLine` end to end
  and read from the ESPN summary by label, not by column position.
- ☑ No serious or critical a11y violations on the box score or the open explainer.

---

## M10 — Team page ☑

A team's own screen, and the favorites mechanism that finally gives Following something
to list. Working notes, including what ESPN does and does not return, are in
`docs/M10-team-page.md`.

**Build order.** The data layer first — provider methods, proxy routes, and the pure
functions behind the derived stats — with no layout attached, then the page on top of
it. Same reasoning as M2: the seam is the interface, so the page cannot be blocked on
an endpoint and the endpoints cannot be blocked on a design.

**Acceptance criteria**

_Route and entry points_

- ☑ `/team/:teamId` renders a team page, and a direct hit or a refresh works.
- ☑ Team names in the standings table, the Following list, and the game detail header
  all navigate to it — in the header, logo and name are one link, so the whole crest is
  the target. The games feed deliberately does not: a row has one destination, the game.
- ☑ No feed row nests one interactive element inside another: the stretched game link
  is the row's only link, and the whole row is still clickable.
- ☑ The back control returns to the previous screen.

_Header_

- ☑ The header carries the team's own colour, from the data, with a fallback for a team
  that has none.
- ☑ Header text switches to dark on a light team colour, clearing AA for large text on
  all 30 of them.
- ☑ Nothing smaller than large text sits directly on the team colour. Three league
  colours cannot clear the normal-text ratio against white _or_ near-black, so the
  chips carry their own pill rather than relying on a text colour that cannot exist.
- ☑ Record, conference rank, and streak render as chips; the rank chip links to
  standings.
- ☑ The Follow / Following control carries `aria-pressed`, and its star is filled only
  when following.

_Favorites_

- ☑ Favorites go through a `FavoritesStore` interface with localStorage behind it; no
  component imports the implementation, so a backend can replace it later.
- ☑ A followed team survives a reload.
- ☑ Unfollowing raises a toast naming the team, carrying Undo and a dismiss control, and
  it clears itself after five seconds.
- ☑ Undo restores the team.
- ☑ Following raises a short toast with no undo.
- ☑ Toasts are announced to assistive tech rather than only drawn.
- ☑ The Following tab lists followed teams, each linking to its team page.

_Tabs_

- ☑ The open tab is reflected in the URL and survives a refresh; `?tab=roster` deep-links
  straight to the roster.
- ☑ Form shows the last five results with a W/L chip, opponent, score and margin, each
  linking to its game; "Show all" expands to the full season and collapses again.
- ☑ Season trend charts point margin per game, wins above the zero line and losses below,
  and carries a text summary that conveys the same thing without the chart.
- ☑ Team leaders show points, rebounds and assists, each linking to that player.
- ☑ The standings snippet shows the team with its neighbours above and below, marks the
  team's own row by more than colour, and links to the full table.
- ☑ The injury report lists player, injury, note and a status badge; a team with no
  injuries says so rather than rendering an empty panel.
- ☑ Schedule lists upcoming games with date, opponent, time and TV, then results, newest
  first.
- ☑ Roster lists number, name, position, height and age, each row linking to the player.
- ☑ Stats show offensive, defensive and net rating, 3PT%, rebounds, pace and turnovers,
  each with a league rank and a bar where fuller means a better rank — including for
  defensive rating and turnovers, where lower is better.
- ☑ News shows headline, category, time ago and a thumbnail.

_Data_

- ☑ `getTeam`, `getTeamSchedule`, `getTeamStats`, `getTeamInjuries` and `getTeamNews` are
  on `DataProvider`; `getTeamRoster` gains height and age.
- ☑ Margin, form, streak and stat rank are pure functions in `src/lib/`, with unit tests.
- ☑ The four ratings and the league ranks ESPN does not publish are computed from
  league-wide data, with the derivation recorded — not fabricated and not quietly
  dropped.
- ☑ Every new endpoint is proxied, Zod-validated, cached, and under contract snapshot.
- ☑ The league-wide injuries payload is filtered to one team at the proxy, so the browser
  never receives the other 29.
- ☑ MockProvider serves Celtics fixtures matching the design; every other team gets its
  real record, rank and streak, with deliberate empty states for the rest.
- ☑ Loading, empty and error each render deliberately on every tab, and one tab's failure
  does not take the page down with it.
- ☑ No serious or critical a11y violations on any of the five tabs.

---

## Later

Shot charts · win probability · alerts · following players as well as teams · other
leagues (the data model and feed grouping already allow for this) · news as a section
rather than a team tab.
