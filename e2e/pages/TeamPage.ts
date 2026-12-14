import { expect, type Locator, type Page } from '@playwright/test';

export type TeamTab = 'Overview' | 'Schedule' | 'Roster' | 'Stats' | 'News';

/** Tab name to the `?tab=` value, with Overview omitted as the default. */
const TAB_PARAM: Record<TeamTab, string | null> = {
  Overview: null,
  Schedule: 'schedule',
  Roster: 'roster',
  Stats: 'stats',
  News: 'news',
};

/** A team's page: header, five tabs, and the follow control. */
export class TeamPage {
  readonly tabs: Locator;
  readonly name: Locator;
  readonly followButton: Locator;
  readonly backLink: Locator;
  readonly toast: Locator;

  constructor(private readonly page: Page) {
    this.tabs = page.getByRole('tablist', { name: 'Team sections' });
    this.name = page.getByRole('heading', { level: 1 });
    this.followButton = page.getByRole('button', { name: /^(Follow|Following)$/ });
    this.backLink = page.getByRole('link', { name: 'Back to standings' });
    // Scoped to the toast host: loading regions are status roles too.
    this.toast = page.locator('.toast-host');
  }

  async goto(teamId: string, options: { tab?: TeamTab } = {}): Promise<void> {
    const param = options.tab ? TAB_PARAM[options.tab] : null;
    await this.page.goto(`/team/${teamId}${param ? `?tab=${param}` : ''}`);
    await this.tabs.waitFor();
  }

  tab(name: TeamTab): Locator {
    return this.tabs.getByRole('tab', { name });
  }

  async openTab(name: TeamTab): Promise<void> {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveAttribute('aria-selected', 'true');
  }

  /** The `?tab=` value the URL should carry for a tab, or null for the default. */
  paramFor(name: TeamTab): string | null {
    return TAB_PARAM[name];
  }

  /**
   * Record, conference rank and streak, as read by a human. The rank chip
   * is itself a link to the standings; the other two are plain.
   */
  chip(text: string | RegExp): Locator {
    return this.page.locator('.team-chip').filter({ hasText: text });
  }

  async isFollowing(): Promise<boolean> {
    return (await this.followButton.getAttribute('aria-pressed')) === 'true';
  }

  /** Clicks follow or unfollow, whichever the control currently offers. */
  async toggleFollow(): Promise<void> {
    const before = await this.isFollowing();
    await this.followButton.click();
    await expect(this.followButton).toHaveAttribute('aria-pressed', String(!before));
  }

  undoButton(): Locator {
    return this.page.getByRole('button', { name: 'Undo' });
  }

  dismissToastButton(): Locator {
    return this.page.getByRole('button', { name: 'Dismiss' });
  }

  formRows(): Locator {
    return this.page.locator('.form-row');
  }

  showAllButton(): Locator {
    return this.page.getByRole('button', { name: /^Show (all|last 5)$/ });
  }

  /** The highlighted row of the standings snippet — the team's own. */
  snippetOwnRow(): Locator {
    return this.page.locator('.snippet__row--team');
  }

  rosterRows(): Locator {
    return this.page.locator('.roster-table tbody tr');
  }

  statRows(): Locator {
    return this.page.locator('.season-stat');
  }

  newsItems(): Locator {
    return this.page.locator('.news__item');
  }

  injuryRows(): Locator {
    return this.page.locator('.injury');
  }
}

/** The Following section, which lists what the team page followed. */
export class FollowingPage {
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.items = page.locator('.following__item');
  }

  async goto(): Promise<void> {
    await this.page.goto('/following');
  }

  item(name: string | RegExp): Locator {
    return this.items.filter({ hasText: name });
  }
}
