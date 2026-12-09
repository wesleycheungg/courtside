import { expect, test } from '@playwright/test';
import { GameDetailPage } from '../pages/GameDetailPage';
import { simTime } from '../support/simClock';

const SIM_GAME = 'sim-live-nyk-bos';
const FINAL_GAME = 'mock-final-gsw-okc';
const OT_GAME = 'mock-final-ot-den-lal';
const SCHEDULED_GAME = 'mock-sched-cle-mil';

test.describe('game detail', () => {
  test('opens on the summary tab @smoke', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME);

    await expect(detail.tab('Summary')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Linescore')).toBeVisible();
  });

  test('moves between all four tabs @smoke', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME);

    for (const tab of ['Box score', 'Plays', 'Shots', 'Summary'] as const) {
      await detail.openTab(tab);
    }
  });

  test('keeps the open tab across a reload @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME);

    await detail.openTab('Plays');
    await expect(page).toHaveURL(/tab=plays/);

    await page.reload();
    await expect(detail.tab('Plays')).toHaveAttribute('aria-selected', 'true');
  });

  test('each team s quarter scores sum to its total @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME);

    const rows = await detail.quarterTotals();
    expect(rows).toHaveLength(2);

    for (const row of rows) {
      const sum = row.cells.reduce((a, b) => a + b, 0);
      expect(sum, `${row.label} quarters should sum to its total`).toBe(row.total);
    }
  });

  test('an overtime game includes its extra period @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(OT_GAME);

    await expect(page.getByRole('columnheader', { name: 'OT1' })).toBeVisible();

    const rows = await detail.quarterTotals();
    for (const row of rows) {
      expect(row.cells).toHaveLength(5);
      expect(row.cells.reduce((a, b) => a + b, 0)).toBe(row.total);
    }
  });

  test('a pre-game summary compares season averages @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SCHEDULED_GAME);

    await expect(detail.teamStatsHeading()).toHaveText('Season Averages');

    // Two form lines above the eight averages.
    await expect(detail.teamStatRows()).toHaveCount(10);
    await expect(detail.teamStatRow('Streak')).toContainText('W6');
    await expect(detail.teamStatRow('Last 10')).toContainText('2-5');
    await expect(detail.teamStatRow('Points Per Game')).toContainText('119.3');
    await expect(detail.teamStatRow('Points Allowed')).toContainText('110.4');

    // Nothing has been played, so neither of the other panels has anything.
    await expect(page.getByRole('heading', { name: 'Linescore' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Game Leaders' })).toBeHidden();
  });

  test('a finished summary keeps its played stats @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME);

    await expect(detail.teamStatsHeading()).toHaveText('Team Stats');
    await expect(detail.teamStatRow('Points Per Game')).toHaveCount(0);
  });

  test('box score switches between teams @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    await expect(detail.teamChip('OKC')).toBeVisible();
    await detail.teamChip('GSW').click();

    await expect(page.getByRole('link', { name: 'S. Curry' })).toBeVisible();
  });

  test('a pre-game box score lists the roster with season averages @regression', async ({
    page,
  }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SCHEDULED_GAME, { tab: 'boxscore' });

    // The home side, so the Bucks roster from the fixtures.
    await expect(detail.rosterRows()).toHaveCount(8);
    await expect(page.getByText('Season averages')).toBeVisible();
    for (const column of ['PTS', 'REB', 'AST', 'FG%']) {
      await expect(page.getByRole('columnheader', { name: column })).toBeVisible();
    }

    // Best scorer first, and the player with no games played dashed out last.
    await expect(detail.rosterRows().first()).toContainText('G. Antetokounmpo');
    await expect(detail.rosterRows().last()).toContainText('C. Livingston');
    await expect(detail.rosterRow('C. Livingston')).toContainText('—');
  });

  test('the team chip switches rosters before tip-off @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SCHEDULED_GAME, { tab: 'boxscore' });

    await expect(page.getByRole('link', { name: 'D. Lillard' })).toBeVisible();
    await detail.teamChip('CLE').click();

    await expect(page.getByRole('link', { name: 'D. Mitchell' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'D. Lillard' })).toBeHidden();
  });

  test('a finished box score numbers every player @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    await expect(page.getByRole('columnheader', { name: '#' })).toBeVisible();
    await expect(detail.jersey(detail.boxScoreRow('S. Gilgeous-Alexander'))).toHaveText(
      '2',
    );

    // No blank cells: every fixture line carries a number.
    const jerseys = await detail.jersey(detail.boxScoreRows()).allInnerTexts();
    expect(jerseys).toHaveLength(await detail.boxScoreRows().count());
    expect(jerseys.every((value) => value.trim().length > 0)).toBe(true);
  });

  test('a live box score numbers every player @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SIM_GAME, { tab: 'boxscore', simTime: simTime.thirdQuarter });

    await expect(detail.jersey(detail.boxScoreRow('J. Tatum'))).toHaveText('0');

    await detail.teamChip('NYK').click();
    await expect(detail.jersey(detail.boxScoreRow('J. Brunson'))).toHaveText('11');
  });

  test('a finished box score rates every player @smoke', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    await expect(page.getByRole('columnheader', { name: /RTG/ })).toBeVisible();
    await expect(detail.rating(detail.boxScoreRow('S. Gilgeous-Alexander'))).toHaveText(
      /9\.5/,
    );

    // A pill on every row, each leading with a number on the scale. Only the
    // leading number is matched: the starred pill also carries the text that
    // tells a screen reader what the star means.
    const ratings = await detail.rating(detail.boxScoreRows()).allInnerTexts();
    expect(ratings).toHaveLength(await detail.boxScoreRows().count());
    expect(ratings.every((value) => /^\d+\.\d\b/.test(value.trim()))).toBe(true);
  });

  test('the rating column stays visible as the stats scroll @regression', async ({
    page,
  }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    const pill = detail.rating(detail.boxScoreRow('S. Gilgeous-Alexander'));
    await expect(pill).toBeInViewport();

    // Scroll the table to its far right; the pinned column must not move away.
    await page
      .locator('.panel__scroll')
      .first()
      .evaluate((node) => node.scrollTo({ left: node.scrollWidth }));

    await expect(pill).toBeInViewport();
  });

  test('exactly one player in the game is starred @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    // OKC's Gilgeous-Alexander is the best in this fixture, so the away side
    // carries no star at all — the award is the game's, not each team's.
    await expect(detail.playerOfTheGame()).toHaveCount(1);
    await expect(detail.playerOfTheGame()).toContainText('9.5');

    await detail.teamChip('GSW').click();
    await expect(detail.playerOfTheGame()).toHaveCount(0);
  });

  test('a live box score rates every player @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SIM_GAME, { tab: 'boxscore', simTime: simTime.thirdQuarter });

    await expect(detail.rating(detail.boxScoreRow('J. Tatum'))).toHaveText(/8\.8/);
    // Under five minutes nobody is on this fixture, so no row dashes out.
    await expect(detail.rating(detail.boxScoreRows())).toHaveCount(
      await detail.boxScoreRows().count(),
    );
  });

  test('the rating header explains itself and closes again @regression', async ({
    page,
  }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'boxscore' });

    await expect(detail.ratingInfoPanel()).toBeHidden();

    await detail.ratingInfoTrigger().click();
    await expect(detail.ratingInfoPanel()).toBeVisible();
    await expect(detail.ratingInfoPanel()).toContainText('Game Score');
    await expect(detail.ratingInfoPanel()).toContainText('Under 5 minutes');

    // The panel escapes the table's scroll container rather than being
    // clipped by it: its last line can be reached, which is the thing an
    // `overflow-x: auto` ancestor would have made impossible. On a phone the
    // panel is taller than the fold, so reaching it means scrolling.
    const lastBand = detail.ratingInfoPanel().getByText(/player of the game/);
    await lastBand.scrollIntoViewIfNeeded();
    await expect(lastBand).toBeInViewport();

    await page.keyboard.press('Escape');
    await expect(detail.ratingInfoPanel()).toBeHidden();
    await expect(detail.ratingInfoTrigger()).toBeFocused();
  });

  test('a box score row opens that player @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SIM_GAME, { tab: 'boxscore', simTime: simTime.thirdQuarter });

    await page.getByRole('link', { name: 'J. Tatum' }).click();

    await expect(page).toHaveURL(/\/player\/tatum/);
    await expect(page.getByRole('heading', { name: 'Jayson Tatum' })).toBeVisible();
  });

  test('plays are newest first with a running score @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SIM_GAME, { tab: 'plays', simTime: simTime.thirdQuarter });

    await expect(detail.playRows().first()).toContainText('4:12');
    await expect(detail.playRows().first()).toContainText('82-87');
  });

  test('the shots tab explains itself rather than showing nothing @regression', async ({
    page,
  }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(FINAL_GAME, { tab: 'shots' });

    await expect(page.getByText(/Shot charts need per-shot coordinates/)).toBeVisible();
  });

  test('an unknown game reports a failure with a way back @regression', async ({
    page,
  }) => {
    await page.goto('/game/not-a-game');

    await expect(page.getByRole('alert')).toContainText('Unknown game');
    await expect(page.getByRole('link', { name: 'Back to games' })).toBeVisible();
  });

  test('a live game shows its period and clock @regression', async ({ page }) => {
    const detail = new GameDetailPage(page);
    await detail.goto(SIM_GAME, { simTime: simTime.thirdQuarter });

    await expect(page.getByText(/Q3 · \d{1,2}:\d{2}/)).toBeVisible();
  });
});

test.describe('standings', () => {
  test('shows both conferences @smoke', async ({ page }) => {
    await page.goto('/leagues');

    await expect(page.getByRole('button', { name: 'East' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('table')).toBeVisible();

    await page.getByRole('button', { name: 'West' }).click();
    await expect(page).toHaveURL(/conf=west/);
  });

  test('marks playoff and play-in seeds for assistive tech @regression', async ({
    page,
  }) => {
    await page.goto('/leagues');

    const rows = page.locator('.standings tbody tr');
    await expect(rows).toHaveCount(15);
    await expect(rows.nth(0)).toContainText('Playoff position');
    await expect(rows.nth(6)).toContainText('Play-in position');
    await expect(rows.nth(10)).not.toContainText('position');
  });

  test('games behind is zero for the leader and rises down the table @regression', async ({
    page,
  }) => {
    await page.goto('/leagues');

    const gb = await page
      .locator('.standings tbody tr')
      .evaluateAll((rows) =>
        rows.map((row) => row.querySelectorAll('td')[3]?.textContent?.trim() ?? ''),
      );

    expect(gb[0]).toBe('—');
    expect(Number(gb[14])).toBeGreaterThan(Number(gb[1]));
  });
});

test.describe('player', () => {
  test('shows averages, log and splits @smoke', async ({ page }) => {
    await page.goto('/player/tatum');

    await expect(page.getByRole('heading', { name: 'Jayson Tatum' })).toBeVisible();
    await expect(page.getByText('Season averages')).toBeVisible();
    await expect(page.getByText('Game log')).toBeVisible();
    await expect(page.getByText('Shooting')).toBeVisible();
  });

  test('an unknown player reports a failure @regression', async ({ page }) => {
    await page.goto('/player/nobody');

    await expect(page.getByRole('alert')).toContainText('Unknown player');
  });
});
