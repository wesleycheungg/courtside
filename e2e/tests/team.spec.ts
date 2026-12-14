import { expect, test, type Page } from '@playwright/test';
import { FollowingPage, TeamPage, type TeamTab } from '../pages/TeamPage';

const BOSTON = 'bos';
/** A team with a real header and no written squad behind it. */
const UNWRITTEN = 'lal';

const TABS: TeamTab[] = ['Overview', 'Schedule', 'Roster', 'Stats', 'News'];

/**
 * Follows survive a reload because they are in localStorage, which also
 * means one test's follow would leak into the next. Cleared per test rather
 * than relying on Playwright's context isolation alone, since that is the
 * thing under test.
 */
async function clearFollows(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.clear();
  });
}

test.describe('team page', () => {
  test('opens from a team name in the standings @smoke', async ({ page }) => {
    await page.goto('/leagues');
    await page.getByRole('link', { name: 'Celtics' }).first().click();

    const team = new TeamPage(page);
    await expect(page).toHaveURL(/\/team\/bos/);
    await expect(team.name).toHaveText('Boston Celtics');
  });

  test('opens from a team name in the games feed @smoke', async ({ page }) => {
    // The feed row restructure: the row opens the game, the names open the
    // teams, and neither link is nested inside the other.
    await page.goto('/');
    await page.locator('.game-row__team-link').first().click();

    await expect(page).toHaveURL(/\/team\//);
    await expect(new TeamPage(page).tabs).toBeVisible();
  });

  test('opens from the game detail header @regression', async ({ page }) => {
    await page.goto('/game/mock-final-gsw-okc');
    await page.locator('.game-header__team-link').first().click();

    await expect(page).toHaveURL(/\/team\//);
  });

  test('nests no link inside another in the feed @regression', async ({ page }) => {
    // Invalid HTML, and assistive tech cannot reach the inner one.
    await page.goto('/');
    await expect(page.locator('.game-row a a')).toHaveCount(0);
  });

  test('shows the record, rank and streak chips @smoke', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);

    await expect(team.chip('5-2')).toBeVisible();
    await expect(team.chip('2nd in East')).toBeVisible();
    await expect(team.chip('W2')).toBeVisible();
  });

  test('the rank chip opens the standings @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);
    // The chip is the link, not a wrapper around one.
    await team.chip('2nd in East').click();

    await expect(page).toHaveURL(/\/leagues/);
  });

  test('moves between all five tabs, writing each to the URL @smoke', async ({
    page,
  }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);

    for (const tab of TABS) {
      await team.openTab(tab);
      const param = team.paramFor(tab);

      if (param) await expect(page).toHaveURL(new RegExp(`tab=${param}`));
      // Overview is the default and stays out of the URL.
      else await expect(page).not.toHaveURL(/tab=/);
    }
  });

  test('deep links straight to the roster @smoke', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON, { tab: 'Roster' });

    await expect(team.tab('Roster')).toHaveAttribute('aria-selected', 'true');
    await expect(team.rosterRows().first()).toBeVisible();
  });

  test('keeps the open tab across a reload @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);
    await team.openTab('Stats');

    await page.reload();
    await expect(team.tab('Stats')).toHaveAttribute('aria-selected', 'true');
  });

  test('expands the form to the whole season and back @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);

    await expect(team.formRows()).toHaveCount(5);

    await team.showAllButton().click();
    await expect(team.formRows()).toHaveCount(7);

    await team.showAllButton().click();
    await expect(team.formRows()).toHaveCount(5);
  });

  test('marks its own row in the standings snippet @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);

    await expect(team.snippetOwnRow()).toHaveCount(1);
    await expect(team.snippetOwnRow()).toContainText('Celtics');
  });

  test('gives a team with no written squad empty states, not errors @regression', async ({
    page,
  }) => {
    // Every team in the league has a page; only a few have fixtures behind
    // them. A reader should never see a fixture detail.
    const team = new TeamPage(page);
    await team.goto(UNWRITTEN);

    await expect(team.name).toBeVisible();
    await expect(page.getByText(/No games played yet/)).toBeVisible();
    await expect(page.getByText(/roster fixture/i)).toHaveCount(0);
    await expect(page.getByText(/Could not load/)).toHaveCount(0);
  });
});

test.describe('following a team', () => {
  test.beforeEach(async ({ page }) => {
    await clearFollows(page);
  });

  test('follows, survives a reload, and appears on the Following tab @smoke', async ({
    page,
  }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);

    expect(await team.isFollowing()).toBe(false);
    await team.toggleFollow();

    await page.reload();
    await expect(team.followButton).toHaveAttribute('aria-pressed', 'true');

    const following = new FollowingPage(page);
    await following.goto();
    await expect(following.item('Boston Celtics')).toBeVisible();
  });

  test('announces the follow through a live region @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);
    await team.toggleFollow();

    await expect(team.toast).toContainText('Added Boston Celtics to Following');
  });

  test('unfollows, then undo puts it back @smoke', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);
    await team.toggleFollow();
    await expect(team.followButton).toHaveAttribute('aria-pressed', 'true');

    await team.toggleFollow();
    await expect(team.toast).toContainText('Removed Boston Celtics from Following');

    await team.undoButton().click();
    await expect(team.followButton).toHaveAttribute('aria-pressed', 'true');

    // And it is really back, not just the button redrawn.
    const following = new FollowingPage(page);
    await following.goto();
    await expect(following.item('Boston Celtics')).toBeVisible();
  });

  test('dismisses the toast without undoing @regression', async ({ page }) => {
    const team = new TeamPage(page);
    await team.goto(BOSTON);
    await team.toggleFollow();
    await team.toggleFollow();

    await team.dismissToastButton().click();
    await expect(team.toast).toBeEmpty();
    await expect(team.followButton).toHaveAttribute('aria-pressed', 'false');
  });

  test('says so when nothing is followed @regression', async ({ page }) => {
    const following = new FollowingPage(page);
    await following.goto();

    await expect(page.getByText(/No teams followed yet/)).toBeVisible();
  });
});
